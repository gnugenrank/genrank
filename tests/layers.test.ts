// npx tsx tests/layers.test.ts — 얼굴에 바르는 두께와 쓰는 기간
import assert from 'node:assert/strict';
import face from '../data/face.json';
import { CATEGORY_IDS } from '../lib/config';
import { USES, hasLayers, layers, mmText, spanText, timesText } from '../lib/layers';

// 명세(docs/FACE_LAYERS_SPEC.md)의 표. 넓이가 바뀌면 문서도 함께 고칩니다
assert.deepEqual([1, 2, 3, 4, 5].map((n) => mmText(layers('cream', n).mm)), ['약 1mm', '약 3mm', '약 4mm', '약 6mm', '약 7mm']);
assert.deepEqual([1, 2, 3, 4, 5].map((n) => spanText(layers('cream', n).days)), ['약 1달', '약 2달', '약 3달', '약 4달', '약 5달']);
assert.deepEqual([1, 2, 3, 4, 5].map((n) => spanText(layers('sun', n).days)), ['약 2달', '약 5달', '약 7달', '약 10달', '약 12달']);
assert.equal(timesText(layers('sun', 5).body), '약 7번이면 끝나요');
// 식을 쓰지 않고 따로 셈: 250ml를 펴면 250cm3 ÷ 넓이
assert.ok(Math.abs(layers('sun', 5).mm - 2500 / face.faceCm2) < 1e-9);

// 바르는 양: 적게 바를수록 오래 쓰고, 두께는 그대로
assert.equal(spanText(layers('cream', 5, USES.cream[2].dose).days), '약 17달');
assert.equal(spanText(layers('sun', 5, USES.sun[1].dose).days), '약 4년');
for (const c of ['cream', 'sun'] as const) USES[c].slice(1).forEach((u, i) => {
  assert.ok(layers(c, 1, u.dose).days > layers(c, 1, USES[c][i].dose).days);
  assert.equal(layers(c, 1, u.dose).mm, layers(c, 1).mm);
});

// 조금 남은 것
assert.equal(mmText(layers('cream', 0.2).mm), '1mm 미만');
assert.equal(spanText(layers('cream', 0.2).days), '약 6일');
assert.equal(timesText(layers('sun', 0.5).body), '한 번도 다 못 발라요');
// 많을수록 두껍고 오래 씀
for (const c of ['cream', 'sun'] as const) for (let n = 0.5; n < 6; n += 0.5) for (const k of ['mm', 'days', 'body'] as const) assert.ok(layers(c, n + 0.5)[k] > layers(c, n)[k]);

assert.deepEqual(CATEGORY_IDS.filter(hasLayers), ['cream', 'sun']);
console.log('layers ok');
