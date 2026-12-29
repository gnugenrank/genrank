import assert from 'node:assert/strict';
import { parseSaved, savedSentence, toSaved } from '../lib/tone-saved';

const me = { ho: 21, undertone: 'neutral' as const, basis: 'paper' as const, text: '21호 안팎' };
const saved = toSaved(me, '2026-12-29');
assert.deepEqual(parseSaved(JSON.stringify(saved)), saved);
assert.equal(savedSentence(saved), '12월 29일에 잰 내 피부는 21호 안팎, 뉴트럴 톤이에요. 흰 종이로 조명을 맞춰 쟀어요.');
assert.equal(savedSentence({ ...saved, basis: 'rough', text: '19~23호 (어림값)' }), '12월 29일에 잰 내 피부는 19~23호, 뉴트럴 톤이에요. 흰 종이 없이 잰 어림값이에요.');
assert.equal(savedSentence({ ...saved, basis: 'anchor', text: '평소 쓰는 21호 기준' }), '12월 29일에 잰 내 피부는 평소 쓰는 21호 기준, 뉴트럴 톤이에요.');

// 없거나 깨진 값은 읽지 않습니다
for (const bad of [null, '', 'x', '{}', JSON.stringify({ ...saved, undertone: 'pink' }), JSON.stringify({ ...saved, at: '어제' }), JSON.stringify({ ...saved, text: 'a'.repeat(61) })]) {
  assert.equal(parseSaved(bad), null);
}
console.log('tone-saved: ok');
