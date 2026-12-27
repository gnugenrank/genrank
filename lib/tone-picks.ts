/**
 * GenRank의 '쿨톤에 어울리는 립 제품 추천해 줘' 질문에서 AI가 꼽은 제품 (data/tone-picks.json).
 *
 * 한 겹은 "같은 질문의 답이면 쓰임이 겹친다"고 봅니다. 같은 논리로, 톤을 묻는 질문에서 AI 여럿이 꼽은 제품은
 * 그 톤에 어울린다고 봅니다. 기존 판정(lib/check.ts)에 섞이지 않도록 catalog.json과 따로 둡니다.
 * GenRank에 웜톤 질문은 없어서(2026-12-27 확인) 쿨톤만 다룹니다. 꼽히지 않았다고 웜톤이라는 뜻은 아닙니다.
 */
import type { ResultsRes } from './genrank-api';

export const TONE_QUESTIONS = [{ slug: 'beauty-lip-best-general-4', undertone: 'cool' as const, category: 'lip' as const }];

export type TonePick = { name: string; slug?: string; aiCount: number };
export type TonePicks = {
  /** 측정 주. 아직 받지 않았으면 null */
  week: string | null;
  questions: { slug: string; text: string; undertone: 'cool'; aiTotal: number; items: TonePick[] }[];
};

/** API 응답 하나를 화면이 읽는 모양으로. AI가 많이 꼽은 순으로 15개까지 */
export function toPicks(r: ResultsRes['results'][number], undertone: 'cool'): TonePicks['questions'][number] {
  const ok = r.responses.filter((x) => x.status === 'ok');
  const by = new Map<string, { name: string; slug?: string; models: Set<string> }>();
  for (const resp of ok)
    for (const e of resp.entities) {
      const cur = by.get(e.id) ?? { name: e.name, slug: e.slug, models: new Set<string>() };
      cur.models.add(resp.model_id);
      by.set(e.id, cur);
    }
  return {
    slug: r.question.slug,
    text: r.question.text,
    undertone,
    aiTotal: new Set(ok.map((x) => x.model_id)).size,
    items: [...by.values()].map((v) => ({ name: v.name, slug: v.slug, aiCount: v.models.size })).sort((a, b) => b.aiCount - a.aiCount).slice(0, 15),
  };
}
