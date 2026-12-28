// npx tsx tests/weekly.test.ts — 8주 동안 나온 제품 수와, 지난주와 달라진 판정
import assert from 'node:assert/strict';
import raw from '../data/catalog.json';
import history from '../data/history.json';
import { checkPurchase } from '../lib/check';
import type { Catalog } from '../lib/types';
import { average, everyWeek, weekly } from '../lib/weekly';
import { norm } from '../scripts/clean';
import type { History } from '../scripts/history';
import { findChanges, groupNames } from '../scripts/weekly';

// 이름 하나가 다른 이름에 들어 있으면 한 제품. 너무 짧은 이름으로는 묶지 않음
assert.deepEqual(groupNames({ 가나다라수분크림: 1, 가나다라수분크림기획세트: 2, 마바사아토너: 1 }).map((g) => g.length).sort(), [1, 2]);
assert.equal(groupNames({ 가나: 1, 가나수분크림: 1 }).length, 2);

const catalog = raw as unknown as Catalog;
const h = history as unknown as History;
assert.equal(weekly.weeks.at(-1), catalog.weekStart);
assert.deepEqual(Object.keys(weekly.questions).sort(), Object.keys(catalog.questions).sort());
for (const [slug, q] of Object.entries(weekly.questions)) {
  assert.ok(q.every.length <= q.total);
  // '매주 나온 제품'이라고 표시하는 이름은 원래 기록에서도 8주 모두 있어야 함
  for (const key of q.every.flatMap((e) => e.keys)) assert.ok(weekly.weeks.every((w) => h.weeks[w][slug].picks[key]), `${slug} ${key}`);
}
assert.ok(average.total > average.every);
assert.equal(everyWeek(Object.keys(weekly.questions)[0], '없는 제품'), false);

// 달라진 답: 지난주와 이번 주가 정말 다르고, 이번 주 답과 AI 수가 화면의 판정, 자료와 같음
const [prev, now] = weekly.weeks.slice(-2);
const count = (w: string, slug: string, id: string) => (h.weeks[w][slug].picks[norm(catalog.products[id].name)] ?? 0).toString(2).replace(/0/g, '').length;
for (const c of weekly.changes) {
  assert.notEqual(c.before.verdict, c.after.verdict);
  const [item, own] = [catalog.products[c.itemId], catalog.products[c.ownId]];
  const live = checkPurchase(catalog, { productId: item.id, name: item.name, category: item.category }, [{ productId: own.id, name: own.name, category: own.category, status: 'own', savedAt: '' }], null);
  assert.equal(live.verdict, c.after.verdict);
  assert.equal(live.title, c.after.title);
  for (const [w, x] of [[prev, c.before], [now, c.after]] as const) assert.deepEqual([x.item, x.own], [count(w, c.slug, item.id), count(w, c.slug, own.id)]);
}
// 답한 AI가 달라진 주끼리는 견주지 않음
const other = structuredClone(h);
for (const q of Object.values(other.weeks[prev])) q.ok &= ~1;
assert.deepEqual(findChanges(other, prev, catalog), []);
console.log(`weekly ok: 평균 ${average.total}개 중 매주 ${average.every}개, 달라진 답 ${weekly.changes.length}개`);
