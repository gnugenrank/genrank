// npx tsx tests/only.test.ts — "하나만 고르면"에서 그 하나를 읽는 규칙과 자료 검증
import assert from 'node:assert/strict';
import { sameLine } from '../lib/check';
import { only } from '../lib/only';
import { readOnly } from '../scripts/only';

const names = ['가나 수분 립밤', '다라 진정 립밤', '마바 립 에센스'];
const pick = (t: string) => readOnly(t, names)?.pick;
assert.equal(readOnly('가나 수분 립밤을 추천해요.', names), null);
assert.equal(pick('**하나만 고르면 가나 수분 립밤** 추천해요. 다라도 좋아요.'), names[0]);
// 조건 없이 먼저 말한 것
assert.equal(pick('하나만 고른다면 다라, 더 가벼운 걸 원하면 마바를 써 보세요.'), names[1]);
// 조건이 붙거나 둘 이상이면 정하지 않음
assert.equal(pick('하나만 고르라면: 지성은 가나, 건성은 다라를 추천해요.'), null);
assert.equal(pick('하나만 고른다면: 각질이 고민이면 가나를 써 보세요.'), null);
assert.equal(pick('하나만 고르면 처음 듣는 것, 끈적임이 싫으면 가나 쪽이 무난해요.'), null);
assert.equal(pick('- **마바 립 에센스** — 하나만 고른다면 이 제품. 무향이에요.'), names[2]);
// 링크 안의 글자는 답이 아님
assert.equal(pick('하나만 고르면 가나 ([dara.kr](https://dara.kr/다라)) 추천해요.'), names[0]);

assert.equal(only.weeks.length, 8);
assert.ok(only.said <= only.answers && only.questions.length > 0);
for (const q of only.questions) {
  const kinds: string[] = [];
  for (const p of q.picks) {
    assert.ok(only.weeks.includes(p.week) && /만/.test(p.q));
    if (!kinds.some((k) => sameLine(k, p.name) || k === p.name)) kinds.push(p.name);
  }
  assert.equal(kinds.length, q.kinds);
}
console.log(`only ok: ${only.ai} ${only.said}/${only.answers}, 가장 많이 바뀐 질문 ${only.questions[0].slug} ${only.questions[0].kinds}개`);
