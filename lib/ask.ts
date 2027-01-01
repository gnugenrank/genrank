/** 첫 화면에서 바로 답하는 짝 고르기: 살 것과 가진 것. 판단은 lib/check.ts가 합니다. */
import { checkPurchase, topProducts, type Candidate, type CheckResult } from './check';
import { CATEGORIES } from './config';
import type { Catalog, Category, SavedItem } from './types';

export const asOwn = (x: Candidate): SavedItem => ({ ...x, status: 'own', savedAt: '' });
const only = ({ productId, name, category }: Candidate): Candidate => ({ productId, name, category });

/** 종류마다 AI가 많이 꼽은 제품 */
export const choices = (catalog: Catalog, category: Category, n = 8): Candidate[] => topProducts(catalog, category, n).map(only);
export const kinds = CATEGORIES.map((c) => c.id);

/** 답이 분명한 짝일수록 큰 수. 함께 꼽은 AI가 많은 짝, 그 밖에 답할 수 있는 짝, 비교할 수 없는 짝 순서입니다 */
const clear = (r: CheckResult) => (r.reason === 'covered' ? 2 + (r.evidence?.both ?? 0) : r.verdict === 'unsure' ? 0 : 1);

/** 살 것에 맞춰 처음 보여 줄 가진 것: 두 제품을 함께 꼽은 AI가 가장 많은 것 */
export function closest(catalog: Catalog, buy: Candidate): Candidate {
  const both = (o: Candidate) => clear(checkPurchase(catalog, buy, [asOwn(o)], null));
  return choices(catalog, buy.category).filter((o) => o.productId !== buy.productId).sort((a, b) => both(b) - both(a))[0];
}

/** 내 화장대에 있는 것으로 시작하는 짝: 가진 것과 가장 많이 겹치는 제품을 살 것으로 둡니다. 가진 것이 없으면 null */
export function mine(catalog: Catalog, owned: SavedItem[]): { buy: Candidate; own: Candidate } | null {
  const has = new Set(owned.map((o) => o.productId));
  const pairs = owned.flatMap((own) =>
    choices(catalog, own.category)
      .filter((buy) => !has.has(buy.productId))
      .map((buy) => {
        const r = checkPurchase(catalog, buy, [own], null);
        return { buy, own: only(own), n: clear(r) };
      }),
  );
  const best = pairs.sort((a, b) => b.n - a.n)[0];
  return best ? { buy: best.buy, own: best.own } : null;
}

/** 첫 화면을 열자마자 답하는 짝: 얼굴에 쌓아 볼 수 있는 크림에서, 두 제품을 함께 꼽은 AI가 가장 많은 것 */
export function firstPair(catalog: Catalog): { buy: Candidate; own: Candidate } {
  const pairs = choices(catalog, 'cream').map((buy) => {
    const own = closest(catalog, buy);
    return { buy, own, r: checkPurchase(catalog, buy, [asOwn(own)], null) };
  });
  const score = ({ r }: { r: CheckResult }) => (r.reason === 'covered' ? (r.evidence?.both ?? 0) * 10 + (r.evidence?.candidate ?? 0) : -1);
  const { buy, own } = pairs.sort((a, b) => score(b) - score(a))[0];
  return { buy, own };
}

/** 고를 목록을 답할 수 있는 것과 아직 비교할 수 없는 것으로 나눕니다. 순서는 그대로입니다 */
export function split(catalog: Catalog, buy: Candidate, owns: Candidate[]): { yes: Candidate[]; no: Candidate[] } {
  const ok = (o: Candidate) => checkPurchase(catalog, buy, [asOwn(o)], null).verdict !== 'unsure';
  return { yes: owns.filter(ok), no: owns.filter((o) => !ok(o)) };
}
