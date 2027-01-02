'use client';
/**
 * /layers의 본문. AI 말대로 산 크림이나 내가 가진 크림을 얼굴에 한 겹씩 쌓아 두께와 쓰는 기간을 보여 줍니다.
 * 첫 모습은 서버에서도 그려 첫 HTML에 들어가고, 3D는 버튼을 누를 때 받습니다. 내 화장대는 읽기만 하고 고치지 않습니다.
 */
import Image from 'next/image';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import rawCatalog from '@/data/catalog.json';
import { Cutout, cutoutRatio } from '@/components/landing/Cutout';
import { categoryLabel, questionCategory } from '@/lib/config';
import { ais, findRun, follow, followed, questions, unitOf } from '@/lib/followed';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { josa } from '@/lib/josa';
import { shortDate } from '@/lib/later';
import { USES, hasLayers, layers, mmText, spanText, timesText, type LayerCategory } from '@/lib/layers';
import { shortQ } from '@/lib/recommend';
import { parseSaved, useSaved } from '@/lib/storage';
import type { Catalog } from '@/lib/types';
import type { Face, FaceScene } from './FaceScene';
import { PROBLEM, PhotoError, type Problem } from './photo';
import css from './layers.module.css';

const catalog = rawCatalog as Catalog;
const asks = questions.filter((q) => hasLayers(questionCategory(q)));
const ask = (slug: string) => shortQ(catalog.questions[slug]?.text ?? slug);
const KINDS: LayerCategory[] = ['cream', 'sun'];
const LEFT = [
  { left: 1, label: '새것' },
  { left: 0.5, label: '절반쯤' },
  { left: 0.2, label: '거의 다 씀' },
];
/** 가진 것은 5개까지 셉니다. 살 것까지 6겹이고, 미리 그려 둔 그림도 6장입니다 */
const MAX_OWN = 5;

type Jar = { key: string; tag: string; note: string; name: string; jars: number };
type Loaded = { Scene: typeof FaceScene; face: Face };
type Stage = 'shelf' | 'photo' | 'loading' | 'slow' | 'ready' | 'flat' | 'fail';

const canDraw = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

export function Layers({ start }: { start: { slug: string; ai: string } }) {
  const [mode, setMode] = useState<'ai' | 'mine'>('ai');
  const [at, setAt] = useState(start);
  const [kind, setKind] = useState<LayerCategory>('cream');
  /** 가진 것마다 남은 양. 열쇠는 제품 id 또는 직접 더한 순번 */
  const [left, setLeft] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<Record<LayerCategory, number | null>>({ cream: null, sun: null });
  /** 바르는 양: USES의 몇 번째인지 */
  const [use, setUse] = useState<Record<LayerCategory, number>>({ cream: 0, sun: 0 });
  const [saved] = useSaved();
  const [stage, setStage] = useState<Stage>('shelf');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [layer, setLayer] = useState(0);
  const [still, setStill] = useState(false);
  /** 사진에 맞춘 얼굴. 이 화면을 닫으면 사라집니다 */
  const [own3d, setOwn3d] = useState<Face | null>(null);
  const [problem, setProblem] = useState<Problem | 'webgl' | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const turn = useRef(0);

  const run = findRun(at.slug, at.ai);
  const category = mode === 'ai' ? (questionCategory(at.slug) as LayerCategory) : kind;
  const label = categoryLabel(category);
  const unit = unitOf(category);

  const mine = saved.filter((s) => s.status === 'own' && s.category === kind).slice(0, MAX_OWN);
  // 화장대가 비어 있으면 하나 가진 것으로 시작합니다
  const more = Math.min(added[kind] ?? (mine.length ? 0 : 1), MAX_OWN - mine.length);
  const own = [
    ...mine.map((s) => ({ key: s.productId, name: s.name })),
    ...Array.from({ length: more }, (_, i) => ({ key: `${kind}:${i}`, name: `가진 ${label} ${mine.length + i + 1}` })),
  ].map((x) => ({ ...x, jars: left[x.key] ?? 0.5 }));

  const jars: Jar[] =
    mode === 'ai'
      ? (run ? follow(run).bought : []).map((b) => ({ key: b.name, tag: b.name.split(/\s+/)[0], note: shortDate(b.week), name: b.name, jars: 1 }))
      : [
          ...own.map((o) => ({ key: o.key, tag: o.name.startsWith('가진 ') ? `가진 ${label}` : o.name.split(/\s+/)[0], note: LEFT.find((l) => l.left === o.jars)!.label, name: o.name, jars: o.jars })),
          { key: 'buy', tag: '살 것', note: '새것', name: `지금 살 ${label}`, jars: 1 },
        ];

  const have = own.reduce((n, o) => n + o.jars, 0);
  const total = jars.reduce((n, j) => n + j.jars, 0);
  const uses = USES[category];
  const { who, dose } = uses[use[category]];
  const all = layers(category, total, dose);
  const key = jars.map((j) => j.jars).join();
  // 겹을 알릴 때마다 다시 그려지므로, 양이 바뀔 때만 새 배열을 만듭니다(새 배열이면 처음부터 다시 쌓입니다)
  const tops = useMemo(() => {
    let sum = 0;
    return key.split(',').map((n) => layers(category, (sum += Number(n))).mm);
  }, [key, category]);

  const close = () => {
    turn.current++;
    setStage('shelf');
  };
  const loadFace = async (): Promise<Loaded> => {
    if (loaded) return loaded;
    const [mod, file] = await Promise.all([
      import('./FaceScene'),
      fetch('/models/face.glb', { signal: AbortSignal.timeout(20000) }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      }),
    ]);
    const got = { Scene: mod.FaceScene, face: await mod.parseFace(file) };
    setLoaded(got);
    return got;
  };
  const fromPhoto = async (file: File) => {
    const mineTurn = ++turn.current;
    const now = () => mineTurn === turn.current;
    setProblem(null);
    if (!canDraw()) return setProblem('webgl');
    setLayer(0);
    setStill(matchMedia('(prefers-reduced-motion: reduce)').matches);
    setStage('photo');
    try {
      const { shapeFromPhoto } = await import('./photo');
      const [{ shape, data }, { face }, { reshape }] = await Promise.all([shapeFromPhoto(file), loadFace(), import('./FaceScene')]);
      if (!now()) return;
      setOwn3d(reshape(face, data, shape));
      setStage('ready');
    } catch (e) {
      if (!now()) return;
      setProblem(e instanceof PhotoError ? e.why : 'load');
      setStage('shelf');
    }
  };
  const show = async () => {
    const mineTurn = ++turn.current;
    const now = () => mineTurn === turn.current;
    setProblem(null);
    setLayer(0);
    setStill(matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!canDraw()) return setStage('flat');
    if (loaded) return setStage('ready');
    setStage('loading');
    const slow = setTimeout(() => now() && setStage('slow'), 4000);
    try {
      await loadFace();
      if (now()) setStage('ready');
    } catch {
      if (now()) setStage('fail');
    } finally {
      clearTimeout(slow);
    }
  };
  // 첫 화면의 거울, 선반, 판정에서 고른 것을 그대로 이어받아 바로 얼굴을 보여 줍니다
  useEffect(() => {
    const from = new URLSearchParams(window.location.hash.slice(1));
    const jars = Math.round(Number(from.get('jars')));
    const [ai, q, own] = [from.get('ai'), from.get('q'), from.get('mine')];
    if (ai && q && asks.includes(q) && findRun(q, ai)) setAt({ ai, slug: q });
    else if (own === 'cream' || own === 'sun') (setMode('mine'), setKind(own));
    else if (jars >= 1 && jars <= MAX_OWN + 1) {
      const run = findRun(start.slug, start.ai);
      const k = questionCategory(start.slug) as LayerCategory;
      if (!run || Math.min(MAX_OWN + 1, follow(run).bought.length) !== jars) {
        let have = 0;
        try {
          have = parseSaved(JSON.parse(localStorage.getItem('vanity.saved.v1') ?? '[]')).filter((s) => s.status === 'own' && s.category === k).length;
        } catch { /* 저장이 막힌 브라우저 */ }
        const add = Math.max(0, jars - 1 - have);
        setMode('mine');
        setKind(k);
        setAdded((p) => ({ ...p, [k]: add }));
        setLeft(Object.fromEntries(Array.from({ length: add }, (_, i) => [`${k}:${i}`, 1])));
      }
    } else return;
    void show();
    // 들어올 때 한 번만 읽습니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (stage !== 'shelf') box.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [stage]);

  const drawn = stage === 'ready' || stage === 'flat';
  const step = stage === 'flat' ? jars.length - 1 : Math.min(layer, jars.length - 1);
  const done = drawn && step === jars.length - 1;
  const cut = jars.length > 3 ? Math.floor(jars.length / 2) : 0;
  const rows = [jars.slice(0, cut), jars.slice(cut)].filter((r) => r.length);
  const Scene = loaded?.Scene;

  return (
    <div className={`fol ${css.wrap}`}>
      <div className={`band tint sky ${css.hero}`}>
        <div>
          <h1>얼굴에 쌓아 보기</h1>
          <div className={css.say} aria-live="polite">
        {mode === 'ai' ? (
          <p>
            {at.ai}가 맨 먼저 꼽은 {label}
            {josa(label, '을', '를')} 8주 동안 매번 샀다면 <b>{jars.length}{unit}</b>. 얼굴에 한 번에 다 바르면
          </p>
        ) : (
          <p>
            {own.length ? <>지금 있는 것만으로 <b>{spanText(layers(category, have, dose).days)}</b> 써요. 하나 더 사서 얼굴에 한 번에 다 바르면</> : <>하나 사서 얼굴에 한 번에 다 바르면</>}
          </p>
        )}
        <p className={css.mm}>{mmText(all.mm)}</p>
        <p>
          {category === 'cream' ? (
            <>{who} 다 쓰는 데 <b>{spanText(all.days)}</b> 걸려요.</>
          ) : (
            <>
              {who} 하루 한 번 얼굴에만 바르면 <b>{spanText(all.days)}</b>. 온몸에 바르면 <b>{timesText(all.body)}</b>.
              {use.sun > 0 && ' 이만큼만 바르면 적힌 SPF만큼 막지는 못해요.'}
            </>
          )}
        </p>
          </div>
        </div>
        <div>
        <div ref={box} className={`${css.stage} ${stage === 'shelf' ? '' : css.open}`} data-stage={stage} style={{ viewTransitionName: 'mirror-layers' }}>
          {stage === 'shelf' && (
            <div className={css.shelf} data-rows={rows.length} style={{ '--ratio': cutoutRatio(category), '--n': Math.max(...rows.map((r) => r.length)) } as CSSProperties}>
              {rows.map((r, i) => (
                <ul key={i}>
                  {r.map((j) => (
                    <li key={j.key}>
                      <Cutout category={category} sizes="180px" priority />
                      <span className={css.tag}>
                        <b>{j.tag}</b>
                        {j.note}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          )}
          {stage === 'photo' && (
            <p className={css.wait} role="status">
              사진에서 얼굴형을 맞추는 중이에요. 처음에는 조금 걸려요.
            </p>
          )}
          {(stage === 'loading' || stage === 'slow') && (
            <p className={css.wait} role="status">
              {stage === 'loading' ? '얼굴을 불러오는 중이에요' : '연결이 느려 얼굴이 늦어지고 있어요'}
            </p>
          )}
          {stage === 'fail' && (
            <div className={css.wait} role="alert">
              <p>얼굴을 불러오지 못했어요. 위의 숫자는 그대로 봐도 돼요.</p>
              <button className="btn" onClick={show}>
                다시 불러오기
              </button>
            </div>
          )}
          {stage === 'ready' && Scene && <Scene key={own3d ? 'own' : 'base'} face={own3d ?? loaded.face} start={own3d ? -0.32 : -0.62} tops={tops} still={still} onLayer={setLayer} onLost={() => setStage('flat')} />}
          {stage === 'flat' && <Image src={`/layers/face-${Math.min(6, Math.max(1, Math.round(total)))}.webp`} alt={`얼굴에 ${label}이 ${mmText(all.mm)} 쌓인 모습`} width={840} height={840} sizes="420px" />}
        </div>
        {drawn && (
          <p className={css.now}>
            <b>{mmText(tops[step])}</b>
            <span>
              {step + 1}겹째, {jars[step].name}
              {mode === 'ai' && ` (${jars[step].note} 주)`}
            </span>
          </p>
        )}
        <button className={`btn primary ${css.go}`} onClick={stage === 'shelf' ? show : close}>
          {stage === 'shelf' ? '얼굴에 다 발라 보기' : '화장품으로 돌아가기'}
        </button>
        </div>
      </div>

      <div className={css.pick}>
        <div className={css.tabs} role="group" aria-label="무엇을 쌓을까요">
          <button aria-pressed={mode === 'ai'} onClick={() => (setMode('ai'), close())}>
            AI 말대로 샀다면
          </button>
          <button aria-pressed={mode === 'mine'} onClick={() => (setMode('mine'), close())}>
            내가 가진 것으로
          </button>
        </div>

        {mode === 'ai' ? (
          <div className={css.selects}>
            <label>
              <span className="sr">어느 AI</span>
              <select value={at.ai} onChange={(e) => (setAt({ ...at, ai: e.target.value }), close())}>
                {ais.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr">어떤 질문</span>
              <select value={at.slug} onChange={(e) => (setAt({ ...at, slug: e.target.value }), close())}>
                {asks.map((q) => (
                  <option key={q} value={q}>
                    {ask(q)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className={css.mine}>
            <div className={css.tabs} role="group" aria-label="종류">
              {KINDS.map((k) => (
                <button key={k} aria-pressed={kind === k} onClick={() => (setKind(k), close())}>
                  {categoryLabel(k)}
                </button>
              ))}
            </div>
            <ul>
              {own.map((o) => (
                <li key={o.key}>
                  <p>{o.name}</p>
                  <div role="group" aria-label={`${o.name}, 남은 양`}>
                    {LEFT.map((l) => (
                      <button key={l.left} aria-pressed={o.jars === l.left} onClick={() => (setLeft({ ...left, [o.key]: l.left }), close())}>
                        {l.label}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <p className={css.count}>
              {own.length < MAX_OWN ? (
                <button onClick={() => (setAdded({ ...added, [kind]: more + 1 }), close())}>가진 {label} 더하기</button>
              ) : (
                <span>{MAX_OWN}개까지 셀 수 있어요</span>
              )}
              {more > 0 && <button onClick={() => (setAdded({ ...added, [kind]: more - 1 }), close())}>하나 빼기</button>}
            </p>
          </div>
        )}
        <div className={css.tabs} role="group" aria-label="바르는 양">
          {uses.map((u, i) => (
            <button key={u.label} aria-pressed={use[category] === i} onClick={() => setUse({ ...use, [category]: i })}>
              {u.label}
            </button>
          ))}
        </div>
      </div>

      <div className={css.more}>
        <Photo onPick={fromPhoto} busy={stage === 'photo'} onReset={own3d ? () => (setOwn3d(null), setLayer(0)) : undefined} />
        {problem && (
          <p className={css.problem} role="alert">
            {problem === 'webgl' ? '이 브라우저에서는 3D 얼굴을 그릴 수 없어 사진을 쓸 수 없어요.' : PROBLEM[problem]}
          </p>
        )}
        <span className="sr" role="status">
          {done ? `다 쌓았어요. ${mmText(all.mm)}` : ''}
        </span>
        <p className={css.note}>
          {stage === 'ready' && '옆으로 끌면 얼굴이 돌아가요. '}한 {unit}{josa(unit, '을', '를')} 50ml로 보고 3D 얼굴 모델의 넓이로 계산했어요. 이렇게 바르라는 뜻은 아니에요.
          {own3d && ' 사진으로는 모양만 맞췄어요. 사진으로 잰 넓이는 정확하지 않아서, 숫자는 모두 기본 얼굴로 세요.'}
        </p>
        <p className={css.links}>
          {mode === 'ai' && (
            <>
              <a href={genrankQuestionUrl(at.slug)} target="_blank" rel="noopener">
                GenRank.com 질문
              </a>
              <span>
                {shortDate(followed.weeks[0])}~{shortDate(followed.weeks.at(-1)!)} 주 측정
              </span>
            </>
          )}
          <a href="/">쓰임이 겹치는지 확인하기</a>
        </p>
      </div>
    </div>
  );
}

/** 사진 고르기. 휴대폰에서는 바로 찍는 버튼도 나옵니다 */
function Photo({ onPick, busy, onReset }: { onPick: (f: File) => void; busy: boolean; onReset?: () => void }) {
  const take = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 같은 사진을 다시 골라도 알아채게 비웁니다
    e.target.value = '';
    if (file) onPick(file);
  };
  return (
    <div className={css.photo}>
      <div role="group" aria-label="내 얼굴형으로 해 보기">
        <label className={`btn ${css.take}`}>
          <input className="sr" type="file" accept="image/*" capture="user" disabled={busy} onChange={take} />
          얼굴 찍기
        </label>
        <label className="btn">
          <input className="sr" type="file" accept="image/*" disabled={busy} onChange={take} />내 사진 고르기
        </label>
        {onReset && (
          <button className="btn" onClick={onReset}>
            기본 얼굴로
          </button>
        )}
      </div>
      <p>정면을 보고 입을 다문 사진이면 내 얼굴형에 쌓아 드려요. 사진은 이 기기 안에서만 쓰고 저장하지 않아요. 처음 한 번 9MB쯤 받아요.</p>
    </div>
  );
}
