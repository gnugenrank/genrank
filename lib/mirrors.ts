/**
 * 첫 화면의 거울 두 개에 보여 줄 실제 자료 (서버에서만 씁니다). 거울이 /layers와 /recommendBySkin으로 들어가는 문입니다.
 * 립 색은 /recommendBySkin이 쓰는 것과 같은 파일에서 읽습니다. 제조사 제품 페이지에서 뽑은 참고색이고 실측값이 아닙니다.
 */
import lips from '@/app/recommendBySkin/_lip/last-good.json';
import { follow, followed } from './followed';

export type Shade = { label: string; color: string };
export type LipPick = { name: string; weeks: number; shades: Shade[] };
export type LipMirror = { ai: string; slug: string; /** 고를 수 있는 색 모두 */ colors: number; picks: LipPick[]; /** 처음 거울에 바를 색: 맨 얼굴에 가장 무난한 쪽 */ start: { pick: number; shade: number } };

const book = lips as Record<string, { shades: Shade[] } | undefined>;
/** 거울 하나에 보여 줄 색은 제품마다 이만큼. 나머지는 안에서 고릅니다 */
const SHOWN = 6;

const away = (hex: string) => Math.hypot(...[0xb0, 0x48, 0x5a].map((v, i) => v - parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)));

/** 색을 아는 립을 가장 여러 개 꼽은 AI와 질문. 그런 AI가 없는 주에는 null이고, 거울은 색 고르기 없이 문으로만 씁니다. */
export function lipMirror(runs = followed.runs): LipMirror | null {
  const all = runs
    .filter((r) => r.slug.startsWith('beauty-lip-'))
    .map((run) => {
      const names = run.first.map((f) => f[0]);
      const picks = follow(run)
        .bought.map(({ name }) => ({ name, weeks: names.filter((n) => n === name).length, shades: book[name]?.shades ?? [] }))
        .filter((p) => p.shades.length > 0);
      return { run, picks };
    })
    .sort((a, b) => b.picks.length - a.picks.length);
  const best = all[0];
  if (!best?.picks.length) return null;
  const picks = best.picks.map((p) => ({
    ...p,
    shades: p.shades.filter((_, i, a) => a.length <= SHOWN || Math.floor((i * SHOWN) / a.length) !== Math.floor(((i - 1) * SHOWN) / a.length)).map(({ label, color }) => ({ label, color })),
  }));
  const calm = picks.flatMap((p, pick) => p.shades.map((s, shade) => ({ pick, shade, far: away(s.color) }))).sort((a, b) => a.far - b.far)[0];
  return {
    ai: best.run.ai,
    slug: best.run.slug,
    colors: best.picks.reduce((n, p) => n + p.shades.length, 0),
    picks,
    start: { pick: calm.pick, shade: calm.shade },
  };
}
