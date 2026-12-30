/** 랜딩 페이지에 보여 줄 실제 데이터 (서버에서만 씁니다). 지어낸 예시 없이 data/catalog.json에서 고릅니다. */
import rawCatalog from '@/data/catalog.json';
import { FIT_RULES, VALUE_SLUGS } from './config';
import { recommend } from './recommend';
import { checkPurchase, topProducts } from './check';
import { pickQuotes } from './quotes';
import { readQuotes } from './quotes.server';
import type { Catalog, Category, Profile, SavedItem } from './types';

const catalog = rawCatalog as Catalog;

/** 종류별로 GenRank에서 읽는 질문 수 */
export function questionCount(c: Category) {
  return new Set([...FIT_RULES[c].map((r) => r.slug), ...(VALUE_SLUGS[c] ? [VALUE_SLUGS[c]!] : [])]).size;
}

/** 실제 데이터로 만든 판단 예시, 답마다 하나씩: 겹치는 짝, 쓰임이 다른 짝, 근거가 모자라 비교하지 못하는 짝 */
export function checkSamples() {
  const find = (order: Category[], reason: 'covered' | 'different' | 'thin') => {
    for (const category of order) {
      const top = topProducts(catalog, category, 8);
      // 근거가 모자란 제품은 상위 목록 밖에 있습니다
      for (const item of reason === 'thin' ? topProducts(catalog, category, 40) : top)
        for (const o of top) {
          if (o.productId === item.productId) continue;
          const own: SavedItem = { ...o, status: 'own', savedAt: '' };
          const result = checkPurchase(catalog, item, [own], null);
          if (result.reason !== reason || !result.evidence) continue;
          const quotes = readQuotes(result.evidence.slug);
          const ids = reason === 'covered' ? [item.productId, own.productId] : [item.productId];
          // 근거를 끝까지 보여 줄 수 있는 짝만: 한 AI가 둘 다 꼽았고, 제품마다 원문 문장이 있음
          if (!quotes || (reason === 'covered' && !result.evidence.both) || pickQuotes(quotes, ids).lead.length < ids.length) continue;
          return { item, own, result, quotes, quoted: reason === 'covered' ? [item, own] : [item] };
        }
    }
    return null;
  };
  return [find(['sun', 'cream', 'base'], 'covered'), find(['serum', 'toner', 'cream'], 'different'), find(['cream', 'base', 'sun'], 'thin')].filter((x) => x !== null);
}
