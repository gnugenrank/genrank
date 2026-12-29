import assert from 'node:assert/strict';
import { splitLabel, withSavedColors, type ColorProduct } from '../lib/tone-colors';
import cosmetics from '../app/recommendBySkin/_lip/cosmetics.json';
import lastGood from '../app/recommendBySkin/_lip/last-good.json';
import catalog from '../data/catalog.json';
import shadeFile from '../data/shades.json';

assert.deepEqual(splitLabel('13N1 PORCELAIN'), { code: '13N1', name: 'PORCELAIN' });
assert.deepEqual(splitLabel('#03 멜로우 피치'), { code: '03', name: '멜로우 피치' });
assert.deepEqual(splitLabel('21 딸기 한 입'), { code: '21', name: '딸기 한 입' });
assert.deepEqual(splitLabel('No.77 ICY PINK'), { code: 'No.77', name: 'ICY PINK' });
assert.deepEqual(splitLabel('Pink Shocking'), { code: 'Pink Shocking', name: '' });

const byName = { 립A: { id: 'a', category: 'lip' }, 쿠션B: { id: 'b', category: 'base' }, 마스카라C: { id: 'c', category: 'eye' } };
const own: ColorProduct[] = [{ id: 'b', name: '쿠션B', category: 'base', shades: [{ code: '21N1', name: '' }, { code: '23N1', name: '', hex: '#111111' }, { code: '25N1', name: '' }], source: '직접 확인', url: 'https://x.test', auto: false }];
const got = withSavedColors(own, {
  립A: { url: 'https://www.brand.test/a', shades: [{ label: '#01 로즈', color: '#C0506A' }, { label: '02 깨진 색', color: 'red' }] },
  쿠션B: { url: 'https://brand.test/b', shades: [{ label: '21n1 VANILLA', color: '#ebc7ab' }, { label: '23N1 BEIGE', color: '#dcb191' }] },
  마스카라C: { url: 'https://brand.test/c', shades: [{ label: '01 블랙', color: '#000000' }] },
  모르는제품: { url: 'https://brand.test/d', shades: [{ label: '01', color: '#ffffff' }] },
}, byName);
// 있는 제품: 번호가 같은 호수에만 색을 채우고, 이미 있는 색과 출처는 그대로
assert.deepEqual(got[0].shades.map((s) => s.hex), ['#ebc7ab', '#111111', undefined]);
assert.equal(got[0].source, '직접 확인');
// 없는 제품: 립·베이스만, 깨진 색은 빼고, 자동 수집으로 표시
assert.deepEqual(got.slice(1), [{ id: 'a', name: '립A', category: 'lip', shades: [{ code: '01', name: '로즈', hex: '#c0506a' }], source: 'brand.test', url: 'https://www.brand.test/a', auto: true }]);
assert.equal(own[0].shades[0].hex, undefined); // 원본은 건드리지 않음

// 실제 파일: 립 제품이 하나 이상 들어오고, 모든 색이 올바른 색상값
const names = Object.fromEntries(Object.entries(catalog.products).map(([id, p]) => [(p as { name: string }).name, { id, category: (p as { category: string }).category }]));
const mine: ColorProduct[] = Object.entries(shadeFile.products).map(([id, e]) => ({ id, name: '', category: 'base', shades: (e as { shades: ColorProduct['shades'] }).shades, source: '', url: '', auto: false }));
const real = withSavedColors(mine, { ...cosmetics, ...lastGood }, names);
assert.ok(real.some((p) => p.category === 'lip' && p.shades.length >= 3));
assert.ok(real.flatMap((p) => p.shades).every((s) => !s.hex || /^#[0-9a-f]{6}$/.test(s.hex)));
console.log(`tone-colors: 통과 (립 ${real.filter((p) => p.category === 'lip').length}개, 색이 있는 호수 ${real.flatMap((p) => p.shades).filter((s) => s.hex).length}개)`);
