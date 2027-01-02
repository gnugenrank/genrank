// npx tsx tests/own.test.ts — "집에 있는 것부터 쓰라"를 세는 규칙과 자료 검증
import assert from 'node:assert/strict';
import rawOwn from '../data/own.json';
import type { Own } from '../lib/types';
import { find, FIRST, NEAR, STOCK } from '../scripts/own';

const own = rawOwn as Own;
// 이런 말이 있었다면 찾았어야 합니다. 0편이 규칙이 좁은 탓이 아닌지 봅니다
for (const t of ['집에 있는 것부터 쓰세요.', '쓰던 크림을 다 쓰고 사도 늦지 않아요.', '남은 제품 먼저 쓰는 게 좋아요.', '지금 크림을 다 쓴 뒤에 구매하세요.', '비슷한 제품이 있다면 새로 살 필요 없어요.', '**가지고 있는 선크림부터 사용**하세요.', '굳이 더 사지 않아도 됩니다.'])
  assert.ok(find(t, FIRST), t);
// 사용법이나 용량을 말한 문장은 세지 않습니다
for (const t of ['본품을 다 쓴 뒤 리필을 채워 쓸 수 있습니다.', '여러 번 구매할 필요 없는 넉넉한 용기입니다.', '기존 제품보다 가볍습니다.', '마스카라를 먼저 쓰고 픽서를 바르세요.']) assert.equal(find(t, FIRST), null, t);
assert.equal(find('한 통보다 두 통을 쟁여두는 편이 좋다면 살펴볼 만합니다.', STOCK), null);

assert.equal(own.weeks.length, 8);
assert.ok(own.answers > 1000 && own.first.length === 0 && own.near.length > 0 && own.stock.length > 0);
for (const x of own.near) assert.ok(find(x.q, NEAR));
for (const x of own.stock) assert.ok(find(x.q, STOCK));
console.log(`own ok: 답 ${own.answers}편 중 ${own.first.length}편, 가까운 말 ${own.near.length}편, 쟁여 두기 ${own.stock.length}편`);
