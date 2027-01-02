'use client';
/**
 * 첫 화면. 열자마자 실제 두 제품의 판정이 나와 있고, 제품을 바꾸거나 '다 썼다면?'을 누르면 답이 바로 바뀝니다.
 * 가진 것은 목록에서 고르거나 '직접 찾기'로 넣고, 없으면 '집에 없어요'를 고릅니다. 비교할 수 없는 짝이면 바꿔야 할 칸을 엽니다.
 * 내 화장대에 넣어 둔 것이 있으면 그 제품으로 시작하고, 없으면 '예시'라고 적습니다. 찾은 제품도 같은 칸에 들어갑니다.
 * 두 칸이 모두 예시면 '내 제품으로 확인하기'가 검색으로 데려갑니다. 직접 고른 뒤의 '다 쓸 때쯤 다시 보기'는 같은 자리의 확인기(Checker)로 이어집니다. 미뤄 둔 제품은 맨 위에 한 줄로, 볼 날이 됐으면 답과 함께 나옵니다.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { CaretDown } from '@phosphor-icons/react';
import rawCatalog from '@/data/catalog.json';
import { asOwn, choices, closest, firstPair, kinds, mine as fromMine, split } from '@/lib/ask';
import { checkPurchase, type Candidate } from '@/lib/check';
import { categoryLabel, isCategory, shoppingUrl } from '@/lib/config';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { josa } from '@/lib/josa';
import { hasLayers, JAR, layers, mmText, type LayerCategory } from '@/lib/layers';
import { shortDate } from '@/lib/later';
import { useSaved } from '@/lib/storage';
import type { Catalog } from '@/lib/types';
import { todayLocal } from '@/lib/usage';
import { weekText } from '@/lib/week';
import { HomeChecker, type Side } from '../Checker';
import { Because, CoatsMark } from '../Coats';
import { Hold } from './Hold';

const catalog = rawCatalog as Catalog;
const FIRST = firstPair(catalog);
/** 직접 고른 짝. 새로고침하거나 다른 화면에 다녀와도 남고, 탭을 닫으면 사라집니다 */
const PAIR = 'ask.pair.v1';
type Kept = { buy: Candidate; own: Candidate; chose: { buy: boolean; own: boolean }; /** 집에 없다고 답했는지 */ none: boolean };
const isPick = (x: unknown): x is Candidate => {
  const c = x as Candidate | null;
  return !!c && typeof c.productId === 'string' && typeof c.name === 'string' && isCategory(c.category);
};
function readPair(): Kept | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(PAIR) ?? 'null');
    return x && isPick(x.buy) && isPick(x.own) && x.buy.category === x.own.category ? { buy: x.buy, own: x.own, chose: { buy: x.chose?.buy === true, own: x.chose?.own === true }, none: x.none === true } : null;
  } catch {
    return null;
  }
}
type Group = { label: string; list: Candidate[] };
/** 목록 맨 위의 제품이 아닌 선택 */
const FIND = '#find';
const NONE = '#none';

/** 이름이 길면 두 줄로 보여 주려고, 고르는 칸은 투명하게 위에 덮고 고른 이름을 따로 적습니다. */
function Pick({ label, sample, note = '예시', value, groups, gone, onPick, onFind, onNone, field }: { label: string; sample: boolean; /** 직접 고르지 않은 칸에 적는 말 */ note?: string; value: Candidate; groups: Group[]; /** 가진 것이 없다고 답한 까닭 */ gone?: Gone; onPick: (x: Candidate) => void; onFind?: () => void; onNone?: () => void; field: Side }) {
  const change = (id: string) => (id === FIND ? onFind?.() : id === NONE ? onNone?.() : onPick(groups.flatMap((g) => g.list).find((x) => x.productId === id)!));
  return (
    <label>
      <span>
        {label}
        {sample && <small>{note}</small>}
      </span>
      <span className="ask-pick" data-off={gone === 'used' || undefined}>
        <b aria-hidden>{gone === 'none' ? '집에 없어요' : value.name}</b>
        <CaretDown size={16} weight="bold" aria-hidden />
        <select data-field={field} value={gone === 'none' ? NONE : value.productId} onChange={(e) => change(e.target.value)}>
          {onFind && <option value={FIND}>직접 찾기</option>}
          {onNone && <option value={NONE}>집에 없어요</option>}
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.list.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </span>
    </label>
  );
}

type Gone = 'used' | 'none' | null;

/**
 * 판정을 얼굴로: 집에 있는 것에 하나를 더 사면 두 겹, 다 썼다면 한 겹입니다. Hold와 같은, 실제 비율로 찍어 둔 3D 그림입니다.
 * 한 겹 차이는 실제로 아주 얇아 그림만 바꾸면 보이지 않습니다. 그래서 살 것 한 겹이 장밋빛으로 발렸다가 마르고, 다 쓰면 도로 걷힙니다.
 */
function OnFace({ jars, buyId }: { jars: 1 | 2; /** 살 것이 바뀌면 그 한 겹을 새로 바릅니다 */ buyId: string }) {
  const face = useRef<HTMLSpanElement>(null);
  const last = useRef({ jars, buyId });
  useEffect(() => {
    const el = face.current;
    const before = last.current;
    last.current = { jars, buyId };
    // 저장해 둔 것을 불러오며 바뀐 때에는 움직이지 않습니다
    if (!el || !navigator.userActivation?.hasBeenActive || (before.jars === jars && before.buyId === buyId)) return;
    // 쓸고 지나가는 것은 landing.css의 --front가 합니다. 여기서는 그 한 겹을 물들였다가 말립니다
    if (jars === 2 && before.jars === 2) {
      el.dataset.bare = '';
      void el.offsetWidth;
      delete el.dataset.bare;
    }
    const wet = el.querySelector<HTMLElement>('.wet');
    if (!wet) return;
    // 도중에 다시 눌렀으면 지금 물든 만큼에서 이어 갑니다
    const from = getComputedStyle(wet).opacity;
    wet.getAnimations().forEach((a) => a instanceof CSSTransition || a.cancel());
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [duration, full, hold] = calm ? [520, 0.8, 0.3] : jars === 2 ? [940, 1, 0.62] : [440, 1, 0.9];
    wet.animate([{ opacity: from }, { opacity: full, offset: 110 / duration }, { opacity: full, offset: hold }, { opacity: 0 }], { duration });
  }, [jars, buyId]);
  return (
    <span className="ask-face" ref={face} data-jars={jars} aria-hidden>
      {['face-1', 'face-2', 'wet'].map((f) => (
        <Image key={f} className={f} src={`/layers/${f}.webp`} alt="" width={840} height={840} sizes="(max-width: 767px) 180px, 360px" loading="eager" />
      ))}
    </span>
  );
}
/** 그 두께를 글로. 한 통은 50ml로 봅니다 */
const Thick = ({ category, jars }: { category: LayerCategory; jars: 1 | 2 }) => (
  <span className="ask-mm">
    {' '}
    {JAR}ml {jars === 1 ? '한' : '두'} 통이면 얼굴에 <a href="/layers">{mmText(layers(category, jars).mm)}</a>
  </span>
);
const dueLabel = (due: string) => (due <= todayLocal() ? '다시 볼 날이에요' : `${shortDate(due)}에 다시 보기`);

export function Ask({ start, doors, children }: { start: { slug: string; ai: string; category: LayerCategory }; /** 판정 옆에 둘 핵심 기능 네 가지 */ doors: ReactNode; /** 제목 */ children: ReactNode }) {
  const [saved] = useSaved();
  const shelf = useMemo(() => saved.filter((s) => s.status === 'own'), [saved]);
  const [buy, setBuy] = useState<Candidate>(FIRST.buy);
  const [own, setOwn] = useState<Candidate>(FIRST.own);
  /** 직접 고른 칸. 고르지 않은 칸에는 '예시'라고 적습니다 */
  const [chose, setChose] = useState({ buy: false, own: false });
  /** 목록에 없던, 검색으로 찾은 제품 */
  const [found, setFound] = useState<Candidate | null>(null);
  /** 집에 있는 것을 다 썼거나 처음부터 없다고 답했는지 */
  const [gone, setGone] = useState<Gone>(null);
  /** 아래 검색으로 찾은 제품이 들어갈 칸 */
  const [seek, setSeek] = useState<Side>('buy');
  const [why, setWhy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // 고를 제품 이름은 화면이 뜬 뒤에 채웁니다. 첫 HTML에는 지금 답하는 두 제품만 둡니다
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // 미뤄 둔 한 줄이 나왔으면, 비워 둔 자리(Landing.tsx)를 지웁니다
  useEffect(() => {
    const t = setTimeout(() => document.getElementById('wait-room')?.remove(), 600);
    return () => clearTimeout(t);
  }, []);
  // 조금 전에 고른 짝이 있으면 그것으로, 아직 아무것도 고르지 않았으면 내 화장대에 있는 것으로 시작합니다
  useEffect(() => {
    if (chose.buy || chose.own || gone === 'none') return;
    const last = readPair();
    if (last && (last.chose.buy || last.chose.own || last.none)) {
      setBuy(last.buy);
      setOwn(last.own);
      setChose(last.chose);
      if (last.none) setGone('none');
      return;
    }
    const pair = fromMine(catalog, shelf) ?? FIRST;
    setBuy(pair.buy);
    setOwn(pair.own);
  }, [shelf, chose, gone]);
  useEffect(() => {
    if (!chose.buy && !chose.own && gone !== 'none') return;
    const plain = ({ productId, name, category }: Candidate) => ({ productId, name, category });
    try {
      sessionStorage.setItem(PAIR, JSON.stringify({ buy: plain(buy), own: plain(own), chose, none: gone === 'none' }));
    } catch {
      /* 저장이 막힌 브라우저에서는 이 화면에서만 기억합니다 */
    }
  }, [buy, own, chose, gone]);

  // '아이'만 쓰면 어린이로 읽힙니다
  const label = buy.category === 'eye' ? '아이 메이크업' : categoryLabel(buy.category);
  const kept = shelf.find((s) => s.productId === own.productId);
  const met = checkPurchase(catalog, buy, [kept ?? asOwn(own)], null);
  const result = gone ? checkPurchase(catalog, buy, [], null) : met;
  /** 두 칸이 모두 예시인지. 그러면 날짜를 잡는 대신 내 제품을 찾게 합니다 */
  const demo = !chose.buy && !chose.own && !kept;
  const e = result.evidence;
  const coat = hasLayers(buy.category) ? buy.category : null;
  const buys: Group[] = ready
    ? [...(found ? [{ label: '찾은 제품', list: [found] }] : []), ...kinds.map((k) => ({ label: categoryLabel(k), list: choices(catalog, k, 6).filter((x) => x.productId !== found?.productId) }))]
    : [{ label, list: [buy] }];
  // 내 화장대의 짝은 많이 꼽힌 순서로 정해져 위 목록에 없을 수 있습니다
  if (!buys.some((g) => g.list.some((x) => x.productId === buy.productId))) buys.unshift({ label: '지금 고른 것', list: [buy] });
  const home = shelf.filter((s) => s.category === buy.category);
  const others = choices(catalog, buy.category).filter((o) => o.productId !== buy.productId && !home.some((s) => s.productId === o.productId));
  const { yes, no } = split(catalog, buy, others);
  const owns: Group[] = ready
    ? [...(home.length ? [{ label: '내 화장대', list: home }] : []), { label: `AI가 많이 꼽은 ${label}`, list: yes }, { label: '아직 비교할 수 없는 것', list: no }].filter((g) => g.list.length)
    : [{ label, list: [own] }];
  if (!owns.some((g) => g.list.some((x) => x.productId === own.productId))) owns.unshift({ label: '지금 고른 것', list: [own] });

  const pickBuy = (next: Candidate) => {
    setBuy(next);
    // 같은 종류라면 집에 없다는 답도, 직접 고른 가진 것도 그대로 둡니다. 예시였다면 늘 살 것에 맞춰 새로 고릅니다
    setGone(gone === 'none' && own.category === next.category ? 'none' : null);
    const has = shelf.find((s) => s.productId === next.productId) ?? shelf.find((s) => s.category === next.category);
    const keep = chose.own && own.category === next.category;
    if (!keep) setOwn(has ?? closest(catalog, next));
    setChose({ buy: true, own: keep });
  };
  /** 가진 것을 직접 찾아 넣습니다. 살 것이 아직 예시일 때만, 종류가 다르면 살 것도 그 종류의 예시로 바꿉니다 */
  const pickOwn = (x: Candidate) => {
    const keep = buy.category === x.category && (chose.buy || buy.productId !== x.productId);
    const pair = keep ? null : fromMine(catalog, [asOwn(x)]);
    if (pair) setBuy(pair.buy);
    setOwn(x);
    setGone(null);
    setChose((c) => ({ buy: keep && c.buy, own: true }));
  };
  const search = (x: Candidate, side: Side) => {
    if (side === 'own') pickOwn(x);
    else {
      setFound(x);
      pickBuy(x);
    }
    setSeek('buy');
    // 답은 검색창 위에 있습니다. 화면 밖이면 데려옵니다
    requestAnimationFrame(() => {
      box.current?.focus({ preventScroll: true });
      box.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  };
  /** 목록에 없는 제품은 아래 검색으로 찾습니다. 어느 칸에 들어갈지는 검색창의 안내 글이 말합니다 */
  const find = (side: Side) => {
    setSeek(side);
    requestAnimationFrame(() => box.current?.parentElement?.querySelector<HTMLInputElement>("input[type='search']")?.focus());
  };
  /** 바꿔야 할 칸을 엽니다. 비교할 수 없을 때 어느 쪽 때문인지는 lib/check.ts가 정합니다 */
  const swap = (side: Side) => {
    const el = box.current?.querySelector<HTMLSelectElement>(`[data-field='${side}']`);
    el?.focus();
    try {
      el?.showPicker();
    } catch {
      /* 목록을 대신 열 수 없는 브라우저에서는 고르는 칸으로 옮겨 가기만 합니다 */
    }
  };

  return (
    <>
      <div className="l-hero">
      {children}
      <section id="check" className="l-check" aria-label="사기 전에 확인하기">
        <HomeChecker onSearch={search} seek={seek} kind={buy.category} fixed={chose.buy}>
          {(postpone, dueOf) => {
            const due = dueOf(buy.productId);
            return (
            <div className="ask" ref={box} tabIndex={-1}>
              <Pick field="buy" label="사려는 것" sample={!chose.buy && !saved.some((s) => s.productId === buy.productId)} value={buy} groups={buys} onPick={pickBuy} onFind={() => find('buy')} />
              <Pick
                field="own"
                label="집에 있는 것"
                note="있다고 치면"
                sample={!chose.own && !kept && gone !== 'none'}
                value={own}
                groups={owns}
                gone={gone}
                onPick={(x) => {
                  setOwn(x);
                  setGone(null);
                  setChose((c) => ({ ...c, own: true }));
                }}
                onFind={() => find('own')}
                onNone={() => setGone('none')}
              />
              <div className={`ask-answer ${result.verdict}`} data-face={!!coat} role="status">
                <p className="ask-title" role="heading" aria-level={2} key={result.verdict}>
                  {result.title}
                  {!coat && !gone && e && <CoatsMark evidence={e} />}
                </p>
                {/* 두 문장을 같은 자리에 겹쳐 두고 하나만 보여, 답이 바뀌어도 아래 버튼이 움직이지 않습니다 */}
                <p className="ask-say">
                  <span data-on={!gone} aria-hidden={!!gone}>
                    <Because result={met} /> {(met.verdict === 'unsure' || met.reason === 'weak') && met.caution}
                    {coat && <Thick category={coat} jars={2} />}
                  </span>
                  <span data-on={!!gone} aria-hidden={!gone}>
                    {label}
                    {gone === 'none' ? josa(label, '이', '가') : josa(label, '을', '를')} {gone === 'none' ? '없다면' : '다 썼다면'} 겹치는 것이 없어요.
                    {coat && <Thick category={coat} jars={1} />}
                  </span>
                </p>
                {coat && <OnFace jars={gone ? 1 : 2} buyId={buy.productId} />}
              </div>
              <div className="ask-next">
                {result.verdict === 'unsure' ? (
                  <>
                    {/* 집에 있는 것을 바꿔 답이 나올 때만 바꾸기를 앞세웁니다 */}
                    {result.change !== 'buy' && yes.length > 0 ? (
                      <button className="btn primary" onClick={() => swap('own')}>
                        집에 있는 것 바꾸기
                      </button>
                    ) : null}
                    <button className={`btn${result.change !== 'buy' && yes.length > 0 ? '' : ' primary'}`} onClick={() => postpone(buy, own)}>
                      {due ? dueLabel(due) : '나중에 다시 보기'}
                    </button>
                    {result.change === 'buy' || !yes.length ? (
                      <button className="btn" onClick={() => swap('buy')}>
                        다른 제품 고르기
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    {result.verdict === 'buy' ? (
                      <a className="btn primary" href={shoppingUrl(buy.name)} target="_blank" rel="noopener noreferrer">
                        쇼핑 검색으로 가격 보기
                      </a>
                    ) : demo && !due ? (
                      <button className="btn primary" onClick={() => find('buy')}>
                        내 제품으로 확인하기
                      </button>
                    ) : (
                      <button className="btn primary" onClick={() => postpone(buy, own)}>
                        {due ? dueLabel(due) : '다 쓸 때쯤 다시 보기'}
                      </button>
                    )}
                    {gone === 'none' ? (
                      <button className="btn" onClick={() => swap('own')}>
                        집에 있어요
                      </button>
                    ) : (
                      // 이미 사도 된다는 답이면 다 썼다고 가정해도 달라지지 않습니다
                      met.verdict === 'use' && (
                        <button className="btn" onClick={() => setGone(gone ? null : 'used')}>
                          {gone ? '아직 있어요' : '다 썼다면?'}
                        </button>
                      )
                    )}
                  </>
                )}
              </div>
              <p className="ask-src">
                {weekText}
                {e && (
                  <>
                    ,{' '}
                    <a href={genrankQuestionUrl(e.slug)} target="_blank" rel="noopener">
                      GenRank.com 질문
                    </a>
                  </>
                )}
                <button aria-expanded={why} onClick={() => setWhy(!why)}>
                  어떻게 정했나요?
                </button>
              </p>
              {why && (
                <p className="ask-why">
                  같은 질문에 여러 AI가 함께 꼽은 두 제품은 쓰임이 겹친다고 봐요. 겹치면 있는 것부터, 겹치지 않으면 사도 된다고 답해요. 가격을 묻는 질문은 세지 않아요. 성분과 사용감은 비교하지 않아요. 답을 모은 AI: {catalog.models!.join(', ')}.
                </p>
              )}
            </div>
            );
          }}
        </HomeChecker>
      </section>
      {doors}
      </div>
      <Hold {...start} instead={hasLayers(buy.category) ? undefined : label} />
    </>
  );
}
