// npx tsx tests/shade.test.ts — 색 겹침 규칙
import assert from 'node:assert/strict';
import catalog from '../data/catalog.json' with { type: 'json' };
import shades from '../data/shades.json' with { type: 'json' };
import {
  closestOwned, colorShadesOf, compareHex, deltaE, depthOfHo, hasShades, parseShadeName, hexToLab, parseHex, shadeLevel, shadeSentence, shadesOf,
  type Lab, type ShadeFile,
} from '../lib/shade';
import type { Catalog } from '../lib/types';

const near = (a: number, b: number, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// 색상값 읽기
assert.deepEqual(parseHex('#B3324F'), [179, 50, 79]);
assert.deepEqual(parseHex('b3324f'), [179, 50, 79]);
assert.deepEqual(parseHex('#fff'), [255, 255, 255]);
for (const bad of ['', '#12', '#gggggg', 'rgb(1,2,3)', null, 12]) assert.equal(parseHex(bad), null);

// sRGB → Lab: 흰색과 검정, 순색 빨강
const white = hexToLab('#ffffff')!;
near(white[0], 100, 1e-2); near(white[1], 0, 1e-2); near(white[2], 0, 1e-2);
near(hexToLab('#000000')![0], 0);
const red = hexToLab('#ff0000')!;
near(red[0], 53.24, 0.01); near(red[1], 80.09, 0.01); near(red[2], 67.2, 0.01);

// CIEDE2000: Sharma, Wu, Dalal(2005)의 시험값
const pairs: [Lab, Lab, number][] = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
  [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
  [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1],
  [[50, 0, 0], [50, -1, 2], 2.3669],
  [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
  [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[50, 2.5, 0], [61, -5, 29], 22.8977],
  [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
  [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
];
for (const [a, b, want] of pairs) {
  near(deltaE(a, b), want);
  near(deltaE(b, a), want); // 순서를 바꿔도 같은 값
}
assert.equal(deltaE([40, 30, 10], [40, 30, 10]), 0);

// 말로 바꾸는 기준
assert.deepEqual([shadeLevel(0), shadeLevel(2.9), shadeLevel(3), shadeLevel(5.9), shadeLevel(6)], ['same', 'same', 'close', 'close', 'different']);
assert.equal(compareHex('#C4485C', '#C4485C')!.level, 'same');
assert.equal(compareHex('#C4485C', '#C24A5E')!.level, 'same'); // 눈으로 구분하기 어려운 차이
assert.equal(compareHex('#C4485C', '#E8927C')!.level, 'different'); // 로즈와 코랄
assert.equal(compareHex('#C4485C', '없음'), null); // 색상값이 없으면 견주지 않음
assert.equal(compareHex(undefined, '#C4485C'), null);

// 문장: 색을 모르면 모른다고 답함
assert.match(shadeSentence(null), /아직 비교할 수 없어요/);
assert.match(shadeSentence(compareHex('#C4485C', '#C24A5E')), /거의 같은 색/);
assert.match(shadeSentence(compareHex('#C4485C', '#B7405F')), /비슷한 색|거의 같은 색/);
assert.match(shadeSentence(compareHex('#C4485C', '#E8927C')), /다른 색/);

// 가진 색 가운데 가장 가까운 것
const fake: ShadeFile = {
  products: {
    A: { listedAs: 'A', source: 's', url: 'u', checkedAt: '2026-12-27', shades: [{ code: '01', name: '로즈', hex: '#C4485C' }, { code: '02', name: '깨짐', hex: 'x' }] },
    B: { listedAs: 'B', source: 's', url: 'u', checkedAt: '2026-12-27', shades: [{ code: '11', name: '모브로즈', hex: '#C24A5E' }, { code: '12', name: '코랄', hex: '#E8927C' }] },
  },
};
assert.deepEqual(shadesOf(fake, 'A').map((s) => [s.code, s.hex]), [['01', '#C4485C'], ['02', undefined]]); // 깨진 색상값은 없는 것으로
assert.deepEqual(colorShadesOf(fake, 'A').map((s) => s.code), ['01']);
assert.deepEqual(shadesOf(fake, '없는 제품'), []);
const m = closestOwned(fake, { productId: 'A', code: '01' }, [{ productId: 'B', code: '12' }, { productId: 'B', code: '11' }])!;
assert.deepEqual([m.own.code, m.level, m.ownProductId], ['11', 'same', 'B']);
assert.equal(closestOwned(fake, { productId: 'A', code: '01' }, [{ productId: 'B', code: '12' }])!.level, 'different');
assert.equal(closestOwned(fake, { productId: 'A', code: '02' }, [{ productId: 'B', code: '11' }]), null); // 살 색을 모름
assert.equal(closestOwned(fake, { productId: 'A', code: '01' }, [{ productId: 'C', code: '1' }]), null); // 가진 색을 모름
assert.equal(closestOwned(fake, { productId: 'A', code: '01' }, []), null);

// 색을 견주는 종류는 립과 베이스뿐
assert.deepEqual([hasShades('lip'), hasShades('base'), hasShades('cream')], [true, true, false]);

// 이름에서 밝기와 톤 읽기: 브랜드가 적은 것만 읽음
const name = (n: string, c: 'base' | 'lip' = 'base') => parseShadeName(n, c);
assert.deepEqual(name('21N'), { ho: 21, depth: 'medium', undertone: 'neutral' });
assert.deepEqual(name('21C 린넨'), { ho: 21, depth: 'medium', undertone: 'cool' });
assert.deepEqual(name('23W 샌드'), { ho: 23, depth: 'tan', undertone: 'warm' });
assert.deepEqual(name('17호 포슬린'), { ho: 17, depth: 'light' });
assert.deepEqual(name('N21 바닐라'), { ho: 21, depth: 'medium', undertone: 'neutral' });
assert.deepEqual(name('21.5N'), { ho: 21, depth: 'medium', undertone: 'neutral' });
assert.deepEqual(name('13 페어'), { ho: 13, depth: 'fair' });
assert.deepEqual(name('25호'), { ho: 25, depth: 'deep' });
assert.deepEqual(name('쿨 바닐라'), { undertone: 'cool' });
assert.deepEqual(name('21호 웜 베이지'), { ho: 21, depth: 'medium', undertone: 'warm' });
assert.equal(name('글로우'), null); // 적힌 것이 없으면 짐작하지 않음
assert.equal(name('SPF50 PA+++'), null); // 호수가 아닌 숫자
assert.equal(name('2024 리미티드'), null);
assert.deepEqual(name('07 쿨 로즈 업', 'lip'), { undertone: 'cool' }); // 립의 색 번호는 호수가 아님
assert.deepEqual(name('#21 쿨소평가', 'lip'), { undertone: 'cool' });
assert.deepEqual(name('웜 코랄', 'lip'), { undertone: 'warm' });
assert.equal(name('21 베어 그레이프', 'lip'), null);
assert.equal(name('쿨링 민트', 'lip'), null); // '쿨링'은 톤이 아님
assert.deepEqual([13, 17, 19, 21, 22, 23, 25, 27].map(depthOfHo), ['fair', 'light', 'light', 'medium', 'medium', 'tan', 'deep', 'deep']);

// 실제 데이터: 넣은 항목은 모두 립이나 베이스 제품이고, 출처와 확인한 날이 있어야 함. 색상값은 있으면 읽을 수 있어야 함
const real = shades as ShadeFile;
const products = (catalog as unknown as Catalog).products;
for (const [id, e] of Object.entries(real.products)) {
  assert.ok(products[id], `${id}: catalog.json에 없는 제품`);
  assert.ok(hasShades(products[id].category), `${id}: 립이나 베이스가 아님`);
  assert.ok(e.source && /^https:\/\//.test(e.url), `${id}: 출처가 없음`);
  assert.match(e.checkedAt, /^\d{4}-\d{2}-\d{2}$/, `${id}: 확인한 날이 없음`);
  assert.ok(e.shades.length > 0, `${id}: 색이 없음`);
  for (const s of e.shades) {
    assert.ok(s.code && typeof s.name === 'string', `${id}: 호수 이름이 없음`);
    if (s.hex !== undefined) assert.ok(parseHex(s.hex), `${id} ${s.code}: 색상값을 읽을 수 없음`);
  }
  assert.equal(new Set(e.shades.map((s) => s.code)).size, e.shades.length, `${id}: 같은 호수가 두 번 있음`);
}

console.log(`shade: 통과 (호수를 확인한 제품 ${Object.keys(real.products).length}개)`);
