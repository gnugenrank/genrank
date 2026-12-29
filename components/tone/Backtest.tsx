'use client';
/**
 * 백테스트 (/tone/backtest). 같은 얼굴을 여러 조명에서 찍은 사진을 한 번에 재서,
 * 보정 없음, 자동 보정, 흰 종이 보정의 결과가 조명마다 얼마나 흔들리는지 표로 보여 줍니다.
 * 파일 이름의 첫 낱말이 사람(묶음) 이름입니다. 예: '민지_창가.jpg', '민지_형광등.jpg'.
 * 사진은 이 기기 안에서만 다루고 저장하거나 보내지 않습니다.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { deltaE, type Lab } from '@/lib/shade';
import {
  HO_STEPS, ISSUE_TEXT, agreement, checkQuality, groupOf, isUsableWhite, linToLab, linToRgb, measure, pixelsIn, rgbToHex, robustMean, spread, toneOf,
  type Lin, type Measure,
} from '@/lib/tone';
import { findRegions, readPhoto, type Found, type Photo } from './photo';

const MAX_PHOTOS = 60;
type Row = { id: number; name: string; group: string; photo: Photo; found: Found; paper: Lin | null };
type Method = 'none' | 'auto' | 'paper';
const METHOD_LABEL: Record<Method, string> = { none: '보정 없음', auto: '자동 보정', paper: '흰 종이 보정' };
const METHODS: Method[] = ['none', 'auto', 'paper'];

type Result = Record<Method, { lab: Lab; lin: Lin; depth: string; undertone: string; ho: number; ita: number } | null> & { issues: string[] };

function resultOf(row: Row): Result | null {
  const { data, w, h } = row.photo;
  const m = measure(data, w, h, row.found.regions, null);
  if (!m) return null;
  const mp = row.paper ? measure(data, w, h, row.found.regions, row.paper) : null;
  const pack = (lin: Lin) => {
    const lab = linToLab(lin);
    const t = toneOf(lab);
    return { lab, lin, depth: t.depthLabel, undertone: t.undertoneLabel, ho: t.hoValue, ita: t.ita };
  };
  const q = (x: Measure) => checkQuality({ skin: x.rawSkin, corrected: x.skin, left: x.left, right: x.right, clipped: x.clipped, white: x.light?.kind ?? 'none', face: row.found.face });
  return { none: pack(m.rawSkin), auto: m.light ? pack(m.skin) : null, paper: mp?.light?.kind === 'paper' ? pack(mp.skin) : null, issues: q(mp ?? m).issues.map((i) => ISSUE_TEXT[i]) };
}

/** 작은 사진. 누르면 그 자리를 흰 종이로 봅니다. */
function Thumb({ row, onPaper }: { row: Row; onPaper: (white: Lin | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { data, w, h } = row.photo;
  useEffect(() => {
    const c = ref.current!;
    const off = document.createElement('canvas');
    [off.width, off.height] = [w, h];
    off.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0);
    [c.width, c.height] = [192, Math.round((192 * h) / w)];
    const ctx = c.getContext('2d')!;
    ctx.drawImage(off, 0, 0, c.width, c.height);
    const k = c.width / w;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    const { left, right, forehead } = row.found.regions;
    for (const r of [left, right, forehead]) {
      ctx.beginPath();
      ctx.arc(r.x * k, r.y * k, Math.max(3, r.r * k), 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [data, w, h, row.found]);
  return (
    <canvas
      ref={ref}
      className="bt-thumb"
      role="button"
      tabIndex={0}
      aria-label={`${row.name}. 흰 종이가 찍혀 있으면 그 자리를 눌러 주세요.`}
      onPointerDown={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const lin = robustMean(pixelsIn(data, w, h, { x: ((e.clientX - box.left) / box.width) * w, y: ((e.clientY - box.top) / box.height) * h, r: Math.max(4, w * 0.012) }), 0.2);
        onPaper(lin && isUsableWhite(lin) ? lin : null);
      }}
    />
  );
}

export default function Backtest() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState('');
  /** 묶음(사람)마다 실제로 쓰는 호수. 넣으면 잰 호수와 견줘 눈금이 맞는지 봅니다. */
  const [actual, setActual] = useState<Record<string, number>>({});
  const next = useRef(0);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files].slice(0, Math.max(0, MAX_PHOTOS - rows.length));
    let failed = 0;
    for (const [i, file] of list.entries()) {
      setStatus(`재는 중이에요 (${i + 1}/${list.length})`);
      try {
        const photo = await readPhoto(file);
        const found = await findRegions(photo);
        const row: Row = { id: next.current++, name: file.name, group: groupOf(file.name), photo, found, paper: null };
        setRows((r) => [...r, row]);
      } catch {
        failed++;
      }
    }
    setStatus(
      [`${list.length - failed}장을 쟀어요.`, failed && `${failed}장은 읽지 못했어요.`, files.length > list.length && `한 번에 ${MAX_PHOTOS}장까지만 잴 수 있어요.`].filter(Boolean).join(' '),
    );
  };

  const results = useMemo(() => rows.map((row) => ({ row, r: resultOf(row) })), [rows]);

  const groups = useMemo(() => {
    const names = [...new Set(rows.map((r) => r.group))];
    return names.map((g) => {
      const mine = results.filter((x) => x.row.group === g && x.r);
      const by = Object.fromEntries(
        METHODS.map((m) => {
          const got = mine.flatMap((x) => (x.r![m] ? [x.r![m]!] : []));
          const mean = (f: (x: (typeof got)[number]) => number) => Math.round((got.reduce((a, x) => a + f(x), 0) / got.length) * 10) / 10;
          return [m, got.length ? { n: got.length, spread: spread(got.map((x) => x.lab)), depth: agreement(got.map((x) => x.depth))!, undertone: agreement(got.map((x) => x.undertone))!, ho: mean((x) => x.ho), ita: mean((x) => x.ita) } : null];
        }),
      ) as Record<Method, { n: number; spread: number; depth: { top: string; ratio: number }; undertone: { top: string; ratio: number }; ho: number; ita: number } | null>;
      const both = mine.filter((x) => x.r!.auto && x.r!.paper);
      const gap = both.length ? Math.round((both.reduce((s, x) => s + deltaE(x.r!.auto!.lab, x.r!.paper!.lab), 0) / both.length) * 10) / 10 : null;
      return { g, n: mine.length, by, gap };
    });
  }, [rows, results]);

  const csv = () => {
    const head = ['파일', '묶음', '실제 호수', '얼굴 찾기', ...METHODS.flatMap((m) => [`${METHOD_LABEL[m]} L`, 'a', 'b', '밝기', '톤', '밝기 각도', '잰 호수']), '알림'];
    const lines = results.map(({ row, r }) => [
      row.name, row.group, actual[row.group] ?? '', row.found.by === 'mesh' ? '얼굴 메시' : row.found.by === 'skin' ? '피부색으로 대략' : '안내선',
      ...METHODS.flatMap((m) => (r?.[m] ? [...r[m]!.lab.map((v) => v.toFixed(1)), r[m]!.depth, r[m]!.undertone, r[m]!.ita, r[m]!.ho] : ['', '', '', '', '', '', ''])),
      r ? r.issues.join(' / ') : '잴 자리를 찾지 못함',
    ]);
    const text = [head, ...lines].map((l) => l.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = 'tone-backtest.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const pct = (x: { top: string; ratio: number }) => `${x.top} ${Math.round(x.ratio * 100)}%`;
  return (
    <section className="tone" aria-label="백테스트">
      <div className="bt-drop">
        <label className="btn primary">
          사진 여러 장 고르기
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        </label>
        <button type="button" className="btn" disabled={!rows.length} onClick={csv}>표를 CSV로 받기</button>
        <button type="button" className="btn" disabled={!rows.length} onClick={() => { setRows([]); setStatus(''); }}>모두 지우기</button>
        <span role="status">{status}</span>
      </div>

      {groups.length > 0 && (
        <>
          <h2>묶음별로 얼마나 흔들렸나</h2>
          <div className="bt-scroll">
            <table className="bt-table">
              <thead>
                <tr><th>묶음</th><th>사진</th><th>방법</th><th>잰 사진</th><th>피부색이 흔들린 정도</th><th>밝기가 같게 나온 비율</th><th>톤이 같게 나온 비율</th><th>잰 호수 (밝기 각도)</th><th>실제 호수와 차이</th></tr>
              </thead>
              <tbody>
                {groups.flatMap(({ g, n, by, gap }) => [
                  ...METHODS.map((m, i) => (
                    <tr key={`${g}-${m}`}>
                      <td>
                        {i === 0 && (
                          <>
                            {g}
                            <br />
                            <select aria-label={`${g}의 실제 호수`} value={actual[g] ?? ''} onChange={(e) => setActual({ ...actual, [g]: Number(e.target.value) })}>
                              <option value="">실제 호수</option>
                              {HO_STEPS.map((h) => <option key={h} value={h}>{h}호</option>)}
                            </select>
                          </>
                        )}
                      </td>
                      <td>{i === 0 ? `${n}장` : ''}</td>
                      <td>{METHOD_LABEL[m]}</td>
                      {by[m] ? (
                        <><td>{by[m]!.n}장</td><td className={by[m]!.spread < 3 ? 'bt-good' : undefined}>{by[m]!.spread}</td><td>{pct(by[m]!.depth)}</td><td>{pct(by[m]!.undertone)}</td><td>{by[m]!.ho}호 ({by[m]!.ita}°)</td><td>{actual[g] ? `${by[m]!.ho - actual[g] > 0 ? '+' : ''}${Math.round((by[m]!.ho - actual[g]) * 10) / 10}` : ''}</td></>
                      ) : (
                        <td colSpan={6}>{m === 'paper' ? '사진에서 흰 종이를 누르면 나와요' : '어림할 밝은 곳이 없었어요'}</td>
                      )}
                    </tr>
                  )),
                  <tr key={`${g}-gap`}>
                    <td /><td /><td colSpan={7}>{gap === null ? '자동 보정과 흰 종이 보정을 견주려면 흰 종이를 눌러 주세요.' : `자동 보정이 흰 종이 보정에서 벗어난 정도: 평균 ${gap}`}</td>
                  </tr>,
                ])}
              </tbody>
            </table>
          </div>

          <h2>사진마다</h2>
          <div className="bt-scroll">
            <table className="bt-table">
              <thead>
                <tr><th>사진 (흰 종이를 누르기)</th><th>파일</th><th>얼굴 찾기</th>{METHODS.map((m) => <th key={m}>{METHOD_LABEL[m]}</th>)}<th>알림</th></tr>
              </thead>
              <tbody>
                {results.map(({ row, r }) => (
                  <tr key={row.id}>
                    <td><Thumb row={row} onPaper={(paper) => { setRows((rs) => rs.map((x) => (x.id === row.id ? { ...x, paper } : x))); setStatus(paper ? `${row.name}: 흰 종이를 기준으로 쟀어요.` : `${row.name}: 누른 곳이 너무 어둡거나 하얗게 날아갔어요.`); }} /></td>
                    <td>{row.name}<br />{row.group}</td>
                    <td>{row.found.by === 'mesh' ? '얼굴 메시' : row.found.by === 'skin' ? '피부색으로 대략' : '안내선'}</td>
                    {METHODS.map((m) => (
                      <td key={m}>
                        {r?.[m] ? (<><span className="bt-sw" style={{ background: rgbToHex(linToRgb(r[m]!.lin)) }} aria-hidden="true" />{r[m]!.depth}<br />{r[m]!.undertone}</>) : m === 'paper' ? '누르지 않음' : r ? '어림 못함' : '잴 수 없음'}
                      </td>
                    ))}
                    <td className="wrap">{r ? r.issues.join(' ') : '잴 자리를 찾지 못했어요.'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
