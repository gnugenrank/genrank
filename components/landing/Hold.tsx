'use client';
/**
 * 첫 구역 바로 아래. 맨 얼굴에서 시작합니다. 버튼을 누르고 있으면 8주가 지나며, AI가 맨 먼저 꼽은 크림이 산 만큼 얼굴에 쌓입니다.
 * 손을 떼면 멈추고, 다 지나면 쌓인 것 가운데 집에 있는 것을 물어 판정으로 이어집니다.
 * 두께는 lib/layers.ts가 세고, 얼굴은 같은 3D 장면을 0~6겹으로 찍어 둔 그림(public/layers)입니다.
 */
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import rawCatalog from '@/data/catalog.json';
import { categoryLabel } from '@/lib/config';
import { findRun, follow, followed, summary, unitOf } from '@/lib/followed';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { josa } from '@/lib/josa';
import { shortDate } from '@/lib/later';
import { layers, mmText, spanText, timesText, type LayerCategory } from '@/lib/layers';
import { shortQ } from '@/lib/recommend';
import type { Catalog } from '@/lib/types';
import { PileAnswer, tag } from './Followed';

const catalog = rawCatalog as Catalog;
/** 한 주가 지나는 시간(ms). 8주에 3초쯤 걸립니다 */
const WEEK = 360;
/** 찍어 둔 얼굴은 6겹까지입니다 */
const FACES = 6;
/** 손가락이 이만큼(ms) 머물러야 누른 것으로 봅니다. 화면을 넘기다 스친 것과 구분합니다 */
const REST = 110;

export function Hold({ slug, ai, category, instead }: { slug: string; ai: string; category: LayerCategory; /** 위에서 고른 종류의 두께를 잴 수 없을 때 그 이름 */ instead?: string }) {
  /** 지나간 주의 수 */
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { steps, bought } = follow(findRun(slug, ai)!);
  const end = steps.length;

  const stop = () => {
    if (rest.current) clearTimeout(rest.current);
    rest.current = null;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setHeld(false);
  };
  useEffect(() => stop, []);
  // 쌓는 동안에는 손가락이 조금 움직여도 화면이 넘어가지 않게 합니다
  useEffect(() => {
    const el = button.current;
    const hold = (e: TouchEvent) => timer.current && e.cancelable && e.preventDefault();
    el?.addEventListener('touchmove', hold, { passive: false });
    return () => el?.removeEventListener('touchmove', hold);
  }, []);
  useEffect(() => {
    if (at >= end) stop();
  }, [at, end]);
  const go = () => {
    rest.current = null;
    if (timer.current) return;
    // 짧게 눌러도 한 주는 지나갑니다. 끝난 뒤에 누르면 처음부터 다시 합니다
    setAt((n) => (n >= end ? 0 : n + 1));
    setOpen(null);
    setHeld(true);
    timer.current = setInterval(() => setAt((n) => Math.min(end, n + 1)), WEEK);
  };

  const label = categoryLabel(category);
  const unit = unitOf(category);
  const now = at ? steps[at - 1] : null;
  const jars = now?.total ?? 0;
  const done = at >= end;
  const all = layers(category, bought.length);
  const names = bought.map((b) => b.name);
  const q = shortQ(catalog.questions[slug]?.text ?? slug);

  return (
    <section className="fol hold tint sky" aria-label="AI 말대로 샀더라면">
      <div className="fol-say">
        <p role="heading" aria-level={2}>
          {at && !done ? (
            `8주 중 ${at}주째, 얼굴에`
          ) : (
            <>
              {ai}가 맨 먼저 꼽은 {label}
              {josa(label, '을', '를')} 8주 동안 매번 샀다면, 얼굴에{!at && ' 몇 mm일까요?'}
            </>
          )}
        </p>
        <p className="fol-n">
          {jars > 0 && <span>약</span>}
          <b>{Math.round(layers(category, jars).mm)}</b>mm
        </p>
      </div>

      <div className="hold-mirror">
        <span className="hold-face">
          {Array.from({ length: FACES + 1 }, (_, i) => (
            <Image key={i} className="hold-bust" data-on={i <= jars} src={`/layers/face-${i}.webp`} alt="" width={840} height={840} sizes="(max-width: 767px) 100vw, 520px" loading="eager" fetchPriority={i ? 'low' : 'high'} />
          ))}
        </span>
      </div>

      <p className="hold-now">
        {!now ? (
          instead ? (
            <>
              {instead}{josa(instead, '은', '는')} 두께를 잴 수 없어 {label}으로 보여 드려요
            </>
          ) : (
            <>지금은 맨 얼굴이에요</>
          )
        ) : done ? (
          <>
            {label} <b>{bought.length}{unit}</b>, {category === 'cream' ? `많이 발라도 다 쓰는 데 ${spanText(all.days)}` : `온몸에 바르면 ${timesText(all.body)}`}. 다른 AI와 질문까지 세면 평균 {summary.average.toFixed(1)}개예요
          </>
        ) : (
          <>
            {shortDate(now.week)} 주, <b>{now.name ? tag(now.name, names) : '확인 못 함'}</b>
            {now.kind === 'have' ? ' (이미 있음)' : now.kind === 'new' ? `, ${jars}${unit}째` : ''}
          </>
        )}
      </p>
      <button
        ref={button}
        className="hold-go"
        data-held={held}
        data-fresh={at === 0 && !held}
        data-done={done && !held}
        onPointerDown={(e) => {
          if (e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType === 'touch') rest.current = setTimeout(go, REST);
          else go();
        }}
        onPointerUp={() => {
          // 짧게 톡 눌러도 한 주는 지나갑니다
          if (rest.current && !timer.current) go();
          stop();
        }}
        onPointerCancel={stop}
        onKeyDown={(e) => {
          if (e.key !== ' ' && e.key !== 'Enter') return;
          e.preventDefault();
          if (!e.repeat) go();
        }}
        onKeyUp={(e) => {
          e.preventDefault();
          stop();
        }}
        onBlur={stop}
        onContextMenu={(e) => e.preventDefault()}
        // 화면 읽기 프로그램은 누르고 있을 수 없어, 한 번 누르면 끝까지 갑니다
        onClick={(e) => e.detail === 0 && go()}
      >
        <i style={{ scale: `${at / end} 1` }} />
        <span>{done ? '처음부터 다시' : held ? '바르는 중' : at ? '이어서 누르고 있기' : '누르고 있으면 8주 치가 쌓여요'}</span>
      </button>
      <span className="sr" role="status">
        {done ? `${label} ${bought.length}${unit}, 얼굴에 다 바르면 ${mmText(all.mm)}` : ''}
      </span>

      {done && (
        <div className="hold-own">
          <p className="fol-hint">이 중에 집에 있는 게 있나요?</p>
          <ul>
            {bought.map((b) => (
              <li key={b.name}>
                <button aria-pressed={open === b.name} aria-label={`${b.name}, 집에 있어요`} onClick={() => setOpen(open === b.name ? null : b.name)}>
                  <b>{tag(b.name, names)}</b>
                  {shortDate(b.week)}
                </button>
              </li>
            ))}
          </ul>
          {open && <PileAnswer key={open} slug={slug} ai={ai} open={open} />}
          <a className="hold-in" href={`/layers#ai=${encodeURIComponent(ai)}&q=${slug}`}>
            내 얼굴 사진에 쌓아 보기
          </a>
        </div>
      )}

      <details className="fol-more">
        <summary>어떻게 셌나요?</summary>
        <ol>
          {steps.map((s) => (
            <li key={s.week}>
              <span>{shortDate(s.week)}</span>
              {s.kind === 'unknown' ? '맨 먼저 꼽은 제품을 확인하지 못함' : `${s.name}${s.kind === 'have' ? ' (이미 있음)' : ''}`}
            </li>
          ))}
        </ol>
        <p>
          {ai}가 ‘{q}’에 맨 먼저 꼽은 {label} {bought.length}{unit}{josa(unit, '을', '를')} 얼굴에 한 번에 다 바르면 {mmText(all.mm)}예요. 한 {unit}{josa(unit, '은', '는')} 50ml, 얼굴 넓이는 3D 얼굴 모델에서 쟀고, 그림의 두께는 부풀리지 않은 실제 비율이에요. 이렇게 바르라는 뜻은 아니에요.
        </p>
        <p>
          실제 구매 기록이 아니라, GenRank.com이 매주 같은 AI에게 같은 질문을 해서 모은 답으로 해 본 가정이에요. 이름이 거의 같은 제품은 다시 사지 않은 것으로 셌어요. AI와 질문 {summary.runs}가지를 모두 세면 평균 {summary.average.toFixed(1)}개이고, 이 질문은 많이 쌓인 쪽이에요. 제품이 나쁘다거나 AI가 틀렸다는 뜻은 아니에요.
        </p>
        <p>
          <a href={`/if/${slug}`}>다른 AI와 질문으로 보기</a>
        </p>
      </details>
      <p className="fol-src">
        <a href={genrankQuestionUrl(slug)} target="_blank" rel="noopener">
          GenRank.com 질문
        </a>
        <span>
          {ai}, {shortDate(followed.weeks[0])}~{shortDate(followed.weeks.at(-1)!)} 주 측정
        </span>
      </p>
    </section>
  );
}
