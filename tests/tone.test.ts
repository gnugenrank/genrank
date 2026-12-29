// npx tsx tests/tone.test.ts — 사진에서 색 재기와 발색 어림
import assert from 'node:assert/strict';
import { deltaE } from '../lib/shade';
import {
  OPACITY, PAPER, findSkinOval, withFoundLips, hitSpot, moveSpot, ovalRegions, scaleLips, spotAt, agreement, applyColor, balanceChroma, checkQuality, estimateWhite, groupOf, productTone, productToneText, spread, clippedRatio, compareApplied, guideRegions, hexToLin, isUsableWhite, landmarkRegions,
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

// 얼굴 자리를 피부색으로 대략 잡기: 가운데가 아닌 얼굴도 찾음
const off = new Uint8ClampedArray(300 * 400 * 4);
const face = { cx: 190, cy: 150, rx: 60, ry: 81 };
for (let y = 0; y < 400; y++)
  for (let x = 0; x < 300; x++) {
    const inFace = ((x - face.cx) / face.rx) ** 2 + ((y - face.cy) / face.ry) ** 2 <= 1;
    const inNeck = Math.abs(x - face.cx) < 25 && y > face.cy + face.ry - 5 && y < 300; // 목
    off.set(inFace || inNeck ? [214, 170, 140, 255] : [70, 80, 90, 255], (y * 300 + x) * 4);
  }
const oval = findSkinOval(off, 300, 400)!;
assert.ok(Math.abs(oval.cx - face.cx) < 6 && Math.abs(oval.rx - face.rx) < 8, `폭: ${JSON.stringify(oval)}`);
assert.ok(Math.abs(oval.cy - face.cy) < 12, `높이는 폭에서 어림하므로 목이 있어도 얼굴 가운데: ${JSON.stringify(oval)}`);
const or = ovalRegions(oval);
for (const c of [or.left, or.right, or.forehead]) assert.ok(((c.x - face.cx) / face.rx) ** 2 + ((c.y - face.cy) / face.ry) ** 2 < 1, '잴 자리가 얼굴 안');
assert.equal(findSkinOval(plain, W, H), null); // 사진 전체가 피부색이면 알 수 없음
// 전구색 조명 아래의 흰 벽은 피부색처럼 보이지만 얼굴로 잡지 않음
const warm = off.slice();
for (let i = 0; i < 300 * 400; i++) {
  const [r, g, b] = [warm[i * 4], warm[i * 4 + 1], warm[i * 4 + 2]];
  const wall = r === 70; // 배경을 흰 벽으로
  warm.set([Math.round((wall ? 235 : r) * 1), Math.round((wall ? 235 : g) * 0.9), Math.round((wall ? 235 : b) * 0.76)], i * 4);
}
const warmOval = findSkinOval(warm, 300, 400)!;
assert.ok(Math.abs(warmOval.cx - face.cx) < 8 && Math.abs(warmOval.rx - face.rx) < 10, `전구색 조명: ${JSON.stringify(warmOval)}`);
assert.equal(findSkinOval(new Uint8ClampedArray(100 * 100 * 4), 100, 100), null); // 피부색이 없음

// 입술 찾기: 타원의 기본 자리보다 아래·옆에 있어도 붉은 곳을 따라감
const lipAt = { x: face.cx + 8, y: face.cy + 52, rx: 20, ry: 7 };
const withLips = off.slice();
for (let y = 0; y < 400; y++)
  for (let x = 0; x < 300; x++)
    if (((x - lipAt.x) / lipAt.rx) ** 2 + ((y - lipAt.y) / lipAt.ry) ** 2 <= 1) withLips.set([190, 95, 105, 255], (y * 300 + x) * 4);
const oval2 = findSkinOval(withLips, 300, 400)!;
const found = withFoundLips(withLips, 300, 400, oval2, ovalRegions(oval2));
assert.ok(Math.abs(spotAt(found, 'lips').x - lipAt.x) < 3 && Math.abs(spotAt(found, 'lips').y - lipAt.y) < 3, `입술: ${JSON.stringify(spotAt(found, 'lips'))}`);
assert.ok(Math.abs(found.midX - lipAt.x) < 3);
const foundLip = robustMean(found.lips.flatMap((c) => pixelsIn(withLips, 300, 400, c)))!;
near(foundLip[0], toLinear(190), 1e-9); // 잰 색이 입술 색
assert.deepEqual(withFoundLips(off, 300, 400, oval, or), or); // 붉은 곳이 없으면 그대로

// 잴 자리를 사용자가 고치기
assert.equal(hitSpot(or, or.left.x + 3, or.left.y - 2, 20), 'left');
assert.equal(hitSpot(or, spotAt(or, 'lips').x, spotAt(or, 'lips').y + 4, 20), 'lips');
assert.equal(hitSpot(or, 5, 5, 20), null);
const moved = moveSpot(or, 'forehead', 100, 60, 300, 400);
assert.deepEqual([moved.forehead.x, moved.forehead.y, moved.forehead.r, moved.left], [100, 60, or.forehead.r, or.left]);
const lipMoved = moveSpot(or, 'lips', 120, 260, 300, 400);
near(spotAt(lipMoved, 'lips').x, 120, 1e-6); near(spotAt(lipMoved, 'lips').y, 260, 1e-6);
assert.equal(lipMoved.midX, 120);
near(lipMoved.lips[0].x - or.lips[0].x, 120 - spotAt(or, 'lips').x, 1e-6); // 잴 자리도 함께 옮겨짐
assert.deepEqual(moveSpot(or, 'left', -50, 9999, 300, 400).left, { ...or.left, x: 0, y: 399 }); // 사진 밖으로는 못 나감
const big = scaleLips(or, 1.5);
near(spotAt(big, 'lips').y, spotAt(or, 'lips').y, 1e-6);
near(big.lips[0].r, or.lips[0].r * 1.5, 1e-9);
const wid = (r: typeof or) => Math.max(...r.lipPath.map((p) => p[0])) - Math.min(...r.lipPath.map((p) => p[0]));
near(wid(big), wid(or) * 1.5, 1e-6);
// 옮긴 자리로 다시 재면 그 자리의 색이 나옴
const patch = data.slice();
for (let y = 0; y < 30; y++) for (let x = W - 30; x < W; x++) patch.set([40, 200, 40, 255], (y * W + x) * 4);
const g = measure(patch, W, H, moveSpot(moveSpot(moveSpot(regions, 'left', W - 15, 15, W, H), 'right', W - 15, 15, W, H), 'forehead', W - 15, 15, W, H), white)!;
assert.ok(g.skin[1] > g.skin[0] * 2, '세 표시를 초록 칸으로 옮기면 초록이 재짐');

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

// ---- 눈 흰자로 조명 색 어림 ----
{
  const { scleraSpots, scleraWhite, measure: m2, landmarkRegions: lr } = await import('../lib/tone');
  // 478점: 눈동자 가운데와 가장자리, 눈 양 끝만 의미 있는 자리에 둡니다
  const pts = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const set = (i: number, x: number, y: number) => (pts[i] = { x: x / 200, y: y / 200 });
  set(468, 70, 80); set(469, 76, 80); set(33, 55, 80); set(133, 85, 80);
  set(473, 130, 80); set(474, 136, 80); set(263, 145, 80); set(362, 115, 80);
  const spots = scleraSpots(pts, 200, 200);
  assert.equal(spots.length, 4);
  assert.ok(spots.every((c) => Math.abs(c.y - 80) < 0.01 && c.r >= 1.2));
  assert.ok(spots[0].x > 55 && spots[0].x < 64 && spots[1].x > 76 && spots[1].x < 85); // 눈동자와 눈 끝 사이
  assert.equal(scleraSpots(pts.slice(0, 468), 200, 200).length, 0); // 눈동자 점이 없는 모델
  set(33, 63, 80); // 눈이 작게 찍혀 틈이 2화소 미만
  assert.equal(scleraSpots(pts, 200, 200).length, 3);

  const paint = (skin: [number, number, number], white: [number, number, number]) => {
    const d = new Uint8ClampedArray(200 * 200 * 4);
    for (let i = 0; i < 200 * 200; i++) d.set([...skin, 255], i * 4);
    for (const c of spots) for (let y = 70; y < 90; y++) for (let x = Math.floor(c.x - 4); x <= c.x + 4; x++) d.set([...white, 255], (y * 200 + x) * 4);
    return d;
  };
  const skinLin = [0.5, 0.3, 0.22] as [number, number, number];
  // 전구색 조명 아래의 흰자: 붉고 노랗게 찍혀도 흰자 본래의 기를 빼고 조명 색으로 돌려줍니다
  const w1 = scleraWhite(paint([190, 150, 130], [235, 215, 170]), 200, 200, spots, skinLin)!;
  assert.ok(w1 && w1[0] > w1[1] && w1[1] > w1[2]);
  // 흰자가 피부보다 밝지 않으면(눈꺼풀이 잡힘) 쓰지 않습니다
  assert.equal(scleraWhite(paint([190, 150, 130], [150, 110, 95]), 200, 200, spots, skinLin), null);
  assert.equal(scleraWhite(paint([190, 150, 130], [235, 215, 170]), 200, 200, [], skinLin), null);
  void m2; void lr;
}
console.log('tone: 눈 흰자 통과');
