/**
 * 핵심 기능 네 가지. 기능마다 색이 다른 타일 하나이고, 글은 위, 그 기능을 쓴 모습은 아래에 있습니다. 타일 전체가 링크입니다.
 * 첫 화면 안에 네 개가 모두 들어와야 하므로 더하지 않습니다. 움직임은 타일에 손을 댔을 때만 있습니다(landing.css).
 */
import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import cosmetics from '@/app/recommendBySkin/_lip/cosmetics.json';
import { category, count, thick } from '@/app/layers/start';
import { HowFace } from '@/components/HowFace';
import { Cutout, cutoutRatio } from './Cutout';
import { unitOf } from '@/lib/followed';
import type { LipMirror } from '@/lib/mirrors';
import { studioUrl } from '@/lib/studio-url';

/** /recommendBySkin의 기본 얼굴(sample.png)에서 입술 자리. models.mjs의 geometry('female')와 같은 점입니다 */
const LIPS = 'M397 684L440 678L485 669L510 673L535 669L581 676L624 681L588 713L552 739L511 748L470 740L434 715Z';

const Lips = ({ color, className }: { color: string; className?: string }) => (
  <svg className={className} viewBox="0 0 1000 1000" style={{ color }}>
    <path d={LIPS} />
    <path d={LIPS} />
  </svg>
);
const Face = ({ zoom, children }: { zoom: string; children: ReactNode }) => (
  <span className={`door-disc door-face ${zoom}`}>
    <span>
      <Image src="/landing/face.webp" alt="" width={1000} height={1000} sizes="(max-width: 767px) 90vw, 760px" loading="eager" />
      {children}
    </span>
  </span>
);
/** 산 만큼 쌓인 통. 아래 줄부터 채우고, 위로 갈수록 하나씩 줄어듭니다. /layers를 열면 같은 통이 놓여 있습니다 */
function Pile({ n }: { n: number }) {
  const rows: number[] = [];
  let wide = 1;
  while ((wide * (wide + 1)) / 2 < n) wide++;
  for (let left = n; left > 0; wide--) {
    rows.unshift(Math.min(wide, left));
    left -= wide;
  }
  return (
    <span className="door-pile" style={{ '--ratio': cutoutRatio(category), '--wide': Math.max(...rows), '--rows': rows.length } as CSSProperties}>
      {rows.map((k, i) => (
        <span key={i}>
          {Array.from({ length: k }, (_, j) => (
            <Cutout key={j} category={category} sizes="140px" eager />
          ))}
        </span>
      ))}
    </span>
  );
}
/** 호수가 숫자로 적힌 베이스 가운데 가장 여러 단계인 제품에서 밝은 것부터 어두운 것까지 다섯 색 */
const base = Object.values(cosmetics as Record<string, { shades: { label: string; color: string }[] }>)
  .map((p) => p.shades.filter((s) => /^\d\d[A-Z]/.test(s.label)))
  .sort((a, b) => b.length - a.length)[0];
const card = base?.length > 1 ? [0, 0.25, 0.5, 0.75, 1].map((n) => base[Math.round(n * (base.length - 1))]) : [];
/** 색이 얼마나 튀는지: 가장 센 빛과 가장 약한 빛의 차이 */
const vivid = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...c) - Math.min(...c);
};

/** 네 기능의 이름, 주소, 그림. 첫 화면과 각 기능 화면의 끝(Others.tsx)이 함께 씁니다 */
export function doors(lip: LipMirror | null) {
  const pick = lip?.picks[lip.start.pick];
  const shade = pick?.shades[lip!.start.shade];
  // 실제 립 색 가운데 차분한 절반에서 골라, 견본이 입술보다 먼저 보이지 않게 합니다
  const all = [...new Set(lip?.picks.flatMap((p) => p.shades.map((s) => s.color)))].sort((a, b) => vivid(a) - vivid(b));
  const shades = all.slice(0, Math.ceil(all.length / 2));
  const chips = [0, 0.25, 0.5, 0.75].map((n) => shades[Math.floor(n * shades.length)]).filter(Boolean);

  return [
    {
      color: 'sky',
      href: '/layers',
      title: '얼굴에 쌓아 보기',
      say: `AI 말대로 ${count}${unitOf(category)}이면 ${thick}`,
      scene: <Pile n={Math.min(count, 6)} />,
    },
    {
      color: 'coral',
      href: studioUrl(lip && pick ? { ai: lip.ai, slug: lip.slug, lip: pick.name, shade: shade?.label } : {}),
      title: '화장 입혀 보기',
      say: 'AI가 꼽은 색을 얼굴에',
      scene: (
        <>
          <Face zoom="wear">{shade && <Lips color={shade.color} />}</Face>
          <span className="door-chips">
            {chips.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </span>
        </>
      ),
    },
    {
      color: 'butter',
      href: '/mirror',
      title: '바르는 법 배우기',
      say: '내 얼굴에 바를 곳을 표시',
      scene: <HowFace sizes="(max-width: 767px) 90vw, 760px" />,
    },
    {
      color: 'lilac',
      href: '/tone#base',
      title: '내 피부 호수 재기',
      say: '사진으로 내 호수 찾기',
      scene: (
        <span className="door-card">
          {card.map((h, i) => (
            <i key={h.label} style={{ background: h.color }}>
              {(i === 0 || i === card.length - 1) && `${parseInt(h.label, 10)}호`}
            </i>
          ))}
        </span>
      ),
    },
  ];
}

export function Can({ lip }: { lip: LipMirror | null }) {
  return (
    <section id="can" className="can" aria-labelledby="can-title">
      <h2 id="can-title" className="sr">
        할 수 있는 네 가지
      </h2>
      <ul className="can-list">
        {doors(lip).map((d) => (
          <li key={d.title}>
            <a href={d.href} className={`tint ${d.color}`}>
              <strong>{d.title}</strong>
              <span className="door-say">{d.say}</span>
              <span className="door-art" aria-hidden>
                {d.scene}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {/* 휴대폰에서는 머리에 자리가 없어 여기에 둡니다 */}
      <p className="can-more">
        <a href="/found">이번 주 발견</a>
        <a href="#shelf">종류별로 보기</a>
      </p>
    </section>
  );
}
