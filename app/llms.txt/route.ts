/** AI 검색이 읽기 쉽게 정리한 안내 (https://llmstxt.org 형식) */
import rawCatalog from '@/data/catalog.json';
import { overlaps } from '@/lib/check';
import { CATEGORIES } from '@/lib/config';
import { SITE } from '@/lib/site';
import { only, thing } from '@/lib/only';
import { average, weekly } from '@/lib/weekly';
import type { Catalog } from '@/lib/types';

const catalog = rawCatalog as Catalog;
export const dynamic = 'force-static';

export function GET() {
  const rows = overlaps(catalog).map((o) => `- ${o.label}: ${o.pairs}쌍 중 ${o.shared}쌍 (${Math.round(o.ratio * 100)}%)`);
  const text = [
    '# 한 겹',
    '',
    '> 화장품을 사기 전에, 이미 가진 제품과 쓰임이 겹치는지 확인하는 무료 웹앱입니다. 가입이 필요 없습니다.',
    '',
    `출처: GenRank.com, ${catalog.weekStart} 주 측정. 답은 '있는 것부터 쓰기', '사도 돼요', '아직 비교할 수 없어요' 세 가지입니다. 성분과 사용감은 비교하지 않습니다.`,
    '',
    '## 8주 기록에서 찾은 것',
    '',
    `- ${only.ai}는 답 ${only.answers}편 중 ${only.said}편에서 "하나만 고르면"이라고 했고, 그 하나는 ${thing(catalog.questions[only.questions[0].slug].text)} 질문에서 8주 동안 ${only.questions[0].kinds}개였습니다 (${only.weeks[0]}~${only.weeks.at(-1)} 주).`,
    `- 한 질문에 AI ${weekly.ais}곳이 8주 동안 꼽은 화장품은 평균 ${average.total}개이고, 매주 나온 것은 평균 ${average.every}개입니다 (질문 ${average.questions}개, ${weekly.weeks[0]}~${weekly.weeks.at(-1)} 주). 매주 나온다고 더 좋은 제품이라는 뜻은 아닙니다.`,
    '',
    '## 이번 주 같은 종류끼리 겹치는 비율',
    '',
    'AI 2곳 이상이 꼽은 제품을 두 개씩 짝지어, 같은 질문에서 함께 추천된 짝을 셌습니다.',
    '',
    ...rows,
    '',
    '## 페이지',
    '',
    `- [이번 주 발견과 답하는 방법](${SITE}/found)`,
    `- [사기 전에 확인하기](${SITE}/vanity)`,
    `- [AI 말대로 산 크림을 얼굴에 다 바르면 몇 mm인지 보기](${SITE}/layers)`,
    `- [AI가 꼽은 립, 베이스, 아이를 얼굴에 입혀 보기](${SITE}/recommendBySkin)`,
    `- [내 사진으로 피부 호수를 재고 가진 립 색과 살 색이 겹치는지 보기](${SITE}/tone)`,
    ...CATEGORIES.map((c) => `- [${c.label}](${SITE}/c/${c.id})`),
    '',
    '## AI에게 물은 질문과 답',
    '',
    ...Object.values(catalog.questions).map((q) => `- [${q.text}](${SITE}/q/${q.slug})`),
    '',
  ].join('\n');
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
