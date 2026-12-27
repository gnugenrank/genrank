// npx tsx tests/tone.test.ts — 사진에서 색 재기와 발색 어림
import assert from 'node:assert/strict';
import { deltaE } from '../lib/shade';
import {
  OPACITY, PAPER, agreement, applyColor, balanceChroma, checkQuality, estimateWhite, groupOf, productTone, productToneText, spread, clippedRatio, compareApplied, guideRegions, hexToLin, isUsableWhite, landmarkRegions,
  linToLab, linToRgb, luminance, measure, pixelsIn, rgbToHex, rgbToLin, robustMean, skinDistance, toLinear, toSrgb, toneOf, whiteBalance,
  type Lin, type Rgb,
} from '../lib/tone';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const lit = (c: Lin, light: Lin): Lin => [c[0] * light[0], c[1] * light[1], c[2] * light[2]];

// 선형화는 되돌릴 수 있음
for (const v of [0, 1, 10, 128, 200, 255]) near(toSrgb(toLinear(v)), v, 1e-6);
assert.equal(rgbToHex([179.4, 50, 78.6]), '#b3324f');
assert.equal(hexToLin('없음'), null);

// 번들거림과 그림자는 버림
const skin: Rgb = [214, 170, 140];
const mixed: Rgb[] = [...Array<Rgb>(80).fill(skin), ...Array<Rgb>(10).fill([255, 255, 255]), ...Array<Rgb>(10).fill([20, 15, 12])];
const mean = robustMean(mixed)!;
rgbToLin(skin).forEach((v, i) => near(mean[i], v, 1e-9));
assert.equal(robustMean([]), null);
assert.equal(robustMean([skin])![0], toLinear(214)); // 한 화소여도 값이 나옴

// 흰 종이 보정: 조명이 달라도 같은 색이 나옴
const trueSkin = rgbToLin(skin);
const paper: Lin = [PAPER, PAPER, PAPER];
const lights: Lin[] = [[1, 1, 1], [1, 0.82, 0.55], [0.7, 0.85, 1], [0.5, 0.45, 0.4]]; // 한낮, 백열등, 흐린 날 그늘, 어두운 방
const fixed = lights.map((light) => linToLab(whiteBalance(lit(trueSkin, light), lit(paper, light))!));
for (const lab of fixed) assert.ok(deltaE(lab, fixed[0]) < 0.01, '보정한 뒤에는 조명과 무관해야 함');
const raw = lights.map((light) => linToLab(lit(trueSkin, light)));
assert.ok(deltaE(raw[1], raw[0]) > 5, '보정하지 않으면 백열등 아래에서 크게 달라짐');
assert.equal(whiteBalance(trueSkin, [0.01, 0.01, 0.01]), null); // 너무 어둡게 찍힌 종이
assert.equal(whiteBalance(trueSkin, [1, 1, 1]), null); // 하얗게 날아간 종이
assert.ok(isUsableWhite([0.6, 0.55, 0.4]));

// 밝기 단계와 웜·쿨
const tone = (hex: string) => toneOf(linToLab(hexToLin(hex)!));
assert.equal(tone('#F6E0D0').depth, 'fair');
assert.equal(tone('#D6AA8C').depth, 'light');
assert.equal(tone('#C99A78').depth, 'medium');
assert.equal(tone('#8D5A3C').depth, 'deep');
const order = ['#F6E0D0', '#E8C4A8', '#D6AA8C', '#B98A68', '#8D5A3C'].map((x) => tone(x).ita);
assert.deepEqual([...order].sort((a, b) => b - a), order); // 어두운 피부일수록 각도가 작음
assert.equal(tone('#E2B48A').undertone, 'warm');
assert.equal(tone('#E6B4A8').undertone, 'cool');
assert.match(tone('#D6AA8C').ho, /호/);

// 사진 품질
const ok = { skin: trueSkin, left: trueSkin, right: trueSkin, clipped: 0, white: 'paper' as const, face: true };
assert.deepEqual(checkQuality(ok), { issues: [], confidence: 'high' });
assert.deepEqual(checkQuality({ ...ok, white: 'auto' }), { issues: [], confidence: 'mid' }); // 흰 종이가 없어도 문제로 보지 않음
assert.deepEqual(checkQuality({ ...ok, white: 'none' }), { issues: ['no-white'], confidence: 'mid' });
assert.deepEqual(checkQuality({ ...ok, face: false }), { issues: ['no-face'], confidence: 'mid' });
assert.deepEqual(checkQuality({ ...ok, skin: [0.02, 0.015, 0.01] }).issues, ['dark']);
assert.equal(checkQuality({ ...ok, skin: [0.02, 0.015, 0.01] }).confidence, 'low');
assert.deepEqual(checkQuality({ ...ok, clipped: 0.2 }).issues, ['bright']);
assert.deepEqual(checkQuality({ ...ok, right: lit(trueSkin, [0.5, 0.5, 0.5]) }).issues, ['uneven']);
const blue = lit(trueSkin, [0.4, 0.8, 1]); // 파란 조명
assert.deepEqual(checkQuality({ ...ok, white: 'none', skin: blue }).issues, ['cast', 'no-white']);
assert.equal(checkQuality({ ...ok, white: 'none', skin: blue }).confidence, 'low');
assert.deepEqual(checkQuality({ ...ok, white: 'auto', skin: blue, corrected: trueSkin }).issues, []); // 자동으로 색을 뺐으면 괜찮음
assert.deepEqual(checkQuality({ ...ok, white: 'auto', skin: blue, corrected: blue }).issues, ['cast']); // 빼고도 남았으면 알림

// 발색: 같은 입술 위에 올리면 비치는 제품끼리는 견본보다 가까워짐
const lip = hexToLin('#B9706E')!;
const [a, b] = [hexToLin('#C4485C')!, hexToLin('#A83A6A')!];
const swatch = deltaE(linToLab(a), linToLab(b));
const tints = compareApplied(lip, { color: a, kind: 'tint' }, { color: b, kind: 'tint' });
const sticks = compareApplied(lip, { color: a, kind: 'lipstick' }, { color: b, kind: 'lipstick' });
assert.ok(tints.deltaE < sticks.deltaE && sticks.deltaE < swatch);
assert.equal(compareApplied(lip, { color: a, kind: 'tint' }, { color: a, kind: 'tint' }).deltaE, 0);
assert.ok(compareApplied(lip, { color: a, kind: 'tint' }, { color: a, kind: 'lipstick' }).deltaE > 0); // 같은 색이어도 종류가 다르면 달라 보임
applyColor(lip, a, 0).forEach((v, i) => near(v, lip[i]));
applyColor(lip, a, 1).forEach((v, i) => near(v, a[i]));
for (const o of Object.values(OPACITY)) assert.ok(o > 0 && o < 1);
assert.equal(skinDistance(trueSkin, trueSkin), 0);
assert.ok(skinDistance(trueSkin, hexToLin('#E8C4A8')!) < skinDistance(trueSkin, hexToLin('#8D5A3C')!));

// 사진에서 재기: 가짜 사진 (피부색 바탕, 입술 자리만 다른 색, 구석에 흰 종이)
const [W, H] = [200, 260];
const light: Lin = [1, 0.8, 0.6];
const paint = (c: Lin) => linToRgb(lit(c, light)).map(Math.round) as Rgb;
const data = new Uint8ClampedArray(W * H * 4);
const regions = guideRegions(W, H);
const [skinPx, lipPx, paperPx] = [paint(trueSkin), paint(lip), paint(paper)];
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const inLips = regions.lips.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 <= (c.r + 2) ** 2);
    const c = x < 20 && y < 20 ? paperPx : inLips ? lipPx : skinPx;
    data.set([...c, 255], (y * W + x) * 4);
  }
const white = robustMean(pixelsIn(data, W, H, { x: 10, y: 10, r: 6 }))!;
const m = measure(data, W, H, regions, white)!;
assert.ok(deltaE(linToLab(m.skin), linToLab(trueSkin)) < 1, '보정한 피부색이 원래 색과 같아야 함');
assert.ok(deltaE(linToLab(m.lip), linToLab(lip)) < 1, '보정한 입술색이 원래 색과 같아야 함');
assert.equal(m.light!.kind, 'paper');

// 흰 종이를 누르지 않아도: 얼굴 밖의 가장 밝은 곳(여기서는 구석의 흰 물체)으로 조명 색을 어림해 색만 뺌
const auto = measure(data, W, H, regions, null)!;
assert.equal(auto.light!.kind, 'auto');
const [labAuto, labTrue] = [linToLab(auto.skin), linToLab(trueSkin)];
assert.ok(Math.hypot(labAuto[1] - labTrue[1], labAuto[2] - labTrue[2]) < 1.5, '자동 보정 뒤 색 기운이 원래와 같아야 함');
assert.ok(deltaE(linToLab(auto.rawSkin), labTrue) > 5, '보정하지 않은 값에는 조명 색이 섞여 있음');
near(luminance(balanceChroma(trueSkin, [0.8, 0.8, 0.8])), luminance(trueSkin), 1e-6); // 색만 맞추고 밝기는 그대로

// 밝은 곳이 없으면 어림하지 않고 그대로 둠
const plain = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) plain.set([...skinPx, 255], i * 4);
assert.equal(estimateWhite(plain, W, H, regions, lit(trueSkin, light)), null);
const none = measure(plain, W, H, regions, null)!;
assert.equal(none.light, null);
none.skin.forEach((v, i) => near(v, none.rawSkin[i]));
// 얼굴 안의 번들거림은 조명 색으로 쓰지 않음
const shiny = plain.slice();
for (let y = Math.round(regions.forehead.y) - 4; y < regions.forehead.y + 4; y++) for (let x = W / 2 - 4; x < W / 2 + 4; x++) shiny.set([245, 240, 235, 255], (y * W + x) * 4);
assert.equal(estimateWhite(shiny, W, H, regions, lit(trueSkin, light)), null);
// 색이 심하게 치우친 밝은 곳(빨간 벽)은 흰 물체로 보지 않음
const redWall = plain.slice();
for (let y = 0; y < 30; y++) for (let x = 0; x < W; x++) redWall.set([248, 90, 60, 255], (y * W + x) * 4);
assert.equal(estimateWhite(redWall, W, H, regions, lit(trueSkin, light)), null);
near(luminance(m.left), luminance(m.right), 1e-9);
assert.equal(m.clipped, 0);
assert.equal(clippedRatio([[255, 255, 255], [10, 10, 10]]), 0.5);
assert.equal(pixelsIn(data, W, H, { x: -50, y: -50, r: 5 }).length, 0); // 사진 밖
assert.equal(measure(data, W, H, { ...regions, lips: [{ x: -50, y: -50, r: 3 }] }, null), null);

// 얼굴 메시에서 잴 자리
assert.equal(landmarkRegions([], W, H), null);
const pts = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
Object.entries({ 50: [0.35, 0.55], 280: [0.65, 0.55], 151: [0.5, 0.25], 234: [0.2, 0.5], 454: [0.8, 0.5], 0: [0.5, 0.68], 13: [0.5, 0.71], 14: [0.5, 0.72], 17: [0.5, 0.76] })
  .forEach(([i, [x, y]]) => (pts[Number(i)] = { x, y }));
const lr = landmarkRegions(pts, W, H)!;
assert.ok(lr.left.x < lr.right.x);
assert.equal(lr.midX, 100);
assert.equal(lr.lipPath.length, 20);
assert.equal(lr.lips.length, 2);
pts[454] = { x: 0.2, y: 0.5 };
assert.equal(landmarkRegions(pts, W, H), null); // 얼굴 폭을 알 수 없음

// 제품 색의 톤: 이름에 적힌 것이 먼저, 없으면 색으로 어림
assert.deepEqual(productTone({ name: '21N 바닐라', hex: '#e3bfa3' }, 'base'), { ho: 21, depth: 'medium', undertone: 'neutral', basis: 'name' });
const byColor = productTone({ hex: '#e2b48a' }, 'base')!;
assert.deepEqual([byColor.basis, byColor.undertone, byColor.depth], ['color', 'warm', 'light']);
const half = productTone({ name: '17호', hex: '#e2b48a' }, 'base')!; // 호수만 적혀 있으면 톤은 색으로 채움
assert.deepEqual([half.ho, half.depth, half.undertone, half.basis], [17, 'light', 'warm', 'name']);
assert.deepEqual(productTone({ name: '07 쿨 로즈 업', hex: '#e8927c' }, 'lip'), { undertone: 'cool', basis: 'name' }); // 색이 코랄로 보여도 브랜드 표기가 먼저
assert.equal(productTone({ hex: '#e8927c' }, 'lip')!.undertone, 'warm'); // 코랄
assert.equal(productTone({ hex: '#c2478b' }, 'lip')!.undertone, 'cool'); // 자주빛 분홍
assert.equal(productTone({ hex: '#f4f0ee' }, 'lip'), null); // 색이 거의 없는 립밤
assert.equal(productTone({ hex: '없음' }, 'lip'), null);
assert.match(productToneText(productTone({ name: '21N', hex: '#e3bfa3' }, 'base'), 'base'), /뉴트럴 · 21호 \(이름 기준\)/);
assert.match(productToneText(productTone({ hex: '#e8927c' }, 'lip'), 'lip'), /웜.*색으로 어림/);
assert.equal(productToneText(null, 'lip'), '톤을 알 수 없어요');

// 백테스트: 흰 종이 보정을 한 값은 조명이 달라도 모이고, 하지 않은 값은 흩어짐
assert.ok(spread(fixed) < 0.1);
assert.ok(spread(raw) > 5);
assert.equal(spread([fixed[0]]), 0);
assert.deepEqual(agreement(['밝은 편', '밝은 편', '중간', '밝은 편']), { top: '밝은 편', ratio: 0.75 });
assert.equal(agreement([]), null);
assert.deepEqual(['민지_창가.jpg', '민지-형광등 2.png', 'A 백열등.jpg', 'IMG1234.jpg'].map(groupOf), ['민지', '민지', 'A', '전체']);

console.log('tone: 통과');
