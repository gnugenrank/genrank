'use client';
/**
 * 무엇을 할 수 있는지 한 구역으로 보여 줍니다. 줄마다 거울 속 얼굴이 그 기능의 실제 모습으로 바뀝니다.
 * 화면에 들어오면 한 바퀴만 보여 주고 멈춥니다. 손을 대거나 '동작 줄이기'를 켜면 저절로 넘어가지 않습니다.
 * 기능을 더할 때는 ROWS에 한 줄, 거울 안에 장면 하나를 넣습니다.
 */
import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import type { LipMirror } from '@/lib/mirrors';
import { studioUrl } from '@/lib/studio-url';
import { MirrorFrame } from './MirrorFrame';

/** 한 장면을 보여 주는 시간(ms) */
const STAY = 2600;
/** /recommendBySkin의 기본 얼굴(sample.png)에서 입술 자리. models.mjs의 geometry('female')와 같은 점입니다 */
const LIPS = 'M397 684L440 678L485 669L510 673L535 669L581 676L624 681L588 713L552 739L511 748L470 740L434 715Z';
/** 얼굴 안쪽에서 바깥쪽으로 바르는 방향. 같은 얼굴 위의 점입니다 */
const STROKES = ['M470 262Q400 232 318 272', 'M550 262Q620 232 702 272', 'M420 590Q345 588 272 500', 'M602 590Q677 588 750 500', 'M462 800Q385 785 300 672', 'M560 800Q637 785 722 672'];

const Lips = ({ color, className, i }: { color: string; className?: string; i?: number }) => (
  <svg className={className} viewBox="0 0 1000 1000" style={{ color, '--i': i } as CSSProperties}>
    <path d={LIPS} />
    <path d={LIPS} />
  </svg>
);

export function Can({ lip, weeks }: { lip: LipMirror | null; weeks: string }) {
  const [at, setAt] = useState(0);
  const touched = useRef(false);
  const mirror = useRef<HTMLDivElement>(null);
  const pick = lip?.picks[lip.start.pick];
  const shade = pick?.shades[lip!.start.shade];
  const shades = lip?.picks.flatMap((p) => p.shades.map((s) => s.color)) ?? [];
  // 서로 다른 색 셋을 지나 처음 고른 색에서 멈춥니다
  const tour = [0, 0.4, 0.75].map((n) => shades[Math.floor(n * shades.length)]).filter(Boolean).concat(shade?.color ?? []);
  // 반반 비교는 차이가 보이게, 고른 색에서 가장 먼 색을 옆에 둡니다
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const far = (hex: string) => (shade ? Math.hypot(...rgb(hex).map((v, i) => v - rgb(shade.color)[i])) : 0);
  const other = [...shades].sort((a, b) => far(b) - far(a))[0];

  const ROWS = [
    { href: '/layers', title: '얼굴에 쌓아 보기', say: '크림을 다 바르면 얼굴에 몇 mm인지 봐요.' },
    {
      href: studioUrl(lip && pick ? { ai: lip.ai, slug: lip.slug, lip: pick.name, shade: shade?.label } : {}),
      title: '화장 입혀 보기',
      say: lip ? `AI가 꼽은 립 ${lip.picks.length}개, 색 ${lip.colors}가지를 발라 봐요.` : 'AI가 꼽은 립, 베이스, 아이를 발라 봐요.',
    },
    { href: '/mirror', title: '바르는 법 배우기', say: '카메라 속 내 얼굴에 바를 곳과 방향을 그려 줘요.' },
    { href: '/tone', title: '내 피부 호수 재기', say: '사진으로 호수를 재고, 가진 색과 살 색을 반씩 견줘요.' },
    { href: '/vanity', title: '내 화장대 만들기', say: '가진 것을 올려 두면, 다 쓸 무렵 다시 볼 날을 알려 줘요.' },
  ];
  const last = ROWS.length;

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        clearInterval(timer);
        if (!e.isIntersecting || touched.current) return;
        let n = 0;
        timer = setInterval(() => {
          n++;
          if (touched.current || n >= last) clearInterval(timer);
          if (!touched.current) setAt(n % last);
        }, STAY);
      },
      { threshold: 0.6 },
    );
    io.observe(mirror.current!);
    return () => {
      io.disconnect();
      clearInterval(timer);
    };
  }, [last]);
  const show = (i: number) => {
    touched.current = true;
    setAt(i);
  };

  return (
    <section id="can" className="l-section can" aria-labelledby="can-title">
      <h2 id="can-title" className="l-h2">
        거울 앞에서 할 수 있는 다섯 가지
      </h2>
      <div className="can-mirror" ref={mirror} aria-hidden>
        <span className="mir-glass">
          <span className="can-scene can-pile" data-on={at === 0}>
            {Array.from({ length: 7 }, (_, i) => (
              <Image key={i} className="mir-bust" src={`/layers/face-${i}.webp`} alt="" width={840} height={840} sizes="(max-width: 767px) 80vw, 460px" style={{ '--i': i } as CSSProperties} />
            ))}
          </span>
          <span className="can-scene" data-on={at >= 1 && at <= 3}>
            <span className="mir-face" data-near={at === 3}>
              <Image src="/recommendBySkin/sample.png" alt="" width={1254} height={1254} sizes="(max-width: 767px) 110vw, 620px" />
              <span className="can-scene can-lips" data-on={at === 1}>
                {tour.map((color, i) => (
                  <Lips key={i} color={color} i={i} />
                ))}
              </span>
              <span className="can-scene can-how" data-on={at === 2}>
                <svg viewBox="0 0 1000 1000">
                  {STROKES.map((d, i) => {
                    const [x, y] = d.slice(1).split(/[ Q]/);
                    return (
                      <g key={d} style={{ '--i': i >> 1 } as CSSProperties}>
                        <circle cx={x} cy={y} r="13" />
                        <path pathLength={1} d={d} />
                      </g>
                    );
                  })}
                </svg>
              </span>
              <span className="can-scene can-half" data-on={at === 3}>
                {other && <Lips color={other} />}
                {shade && <Lips className="new" color={shade.color} />}
                <i />
              </span>
            </span>
          </span>
          <span className="can-scene can-vanity" data-on={at === 4}>
            <Image src="/landing/hero.webp" alt="" width={1200} height={1200} sizes="(max-width: 767px) 80vw, 460px" />
          </span>
        </span>
        <MirrorFrame lit />
      </div>
      <ul className="can-list">
        {ROWS.map((r, i) => (
          <li key={r.title} data-on={at === i}>
            <a href={r.href} onPointerEnter={() => show(i)} onFocus={() => show(i)}>
              <strong>{r.title}</strong>
              <span>{r.say}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="can-src">
        얼굴은 예시이고, 색은 제조사 제품 페이지에서 뽑은 참고색이에요.
        {lip && (
          <>
            {' '}
            립은 {weeks},{' '}
            <a href={genrankQuestionUrl(lip.slug)} target="_blank" rel="noopener">
              GenRank.com 질문
            </a>
          </>
        )}
      </p>
    </section>
  );
}
