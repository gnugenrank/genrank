import assert from 'node:assert/strict';
import raw from '../data/catalog.json';
import { asOwn, choices, closest, firstPair, kinds, mine } from '../lib/ask';
import { checkPurchase } from '../lib/check';
import type { Catalog } from '../lib/types';

const catalog = raw as Catalog;
const { buy, own } = firstPair(catalog);
assert.equal(buy.category, 'cream', '얼굴에 쌓아 볼 수 있는 크림으로 시작');
assert.notEqual(buy.productId, own.productId);
for (const k of kinds)
  for (const x of choices(catalog, k)) {
    const o = closest(catalog, x);
    assert.ok(o && o.category === k && o.productId !== x.productId, `${x.name}: 같은 종류의 다른 제품을 고름`);
    assert.ok(checkPurchase(catalog, x, [asOwn(o)], null).title);
    assert.equal(checkPurchase(catalog, x, [], null).verdict, 'buy', '다 썼으면 사도 돼요');
  }
// 내 화장대가 있으면 그 제품으로 시작하고, 이미 가진 것을 사라고 하지 않습니다
assert.equal(mine(catalog, []), null);
const [a, b] = choices(catalog, 'sun');
const from = mine(catalog, [asOwn(a), asOwn(b)])!;
assert.ok([a.productId, b.productId].includes(from.own.productId));
assert.ok(![a.productId, b.productId].includes(from.buy.productId) && from.buy.category === 'sun');
console.log('ask: 통과');
