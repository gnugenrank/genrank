/**
 * 얼굴 부위와 화살표를 MediaPipe 얼굴 점 번호로 적은 표.
 * 화면 왼쪽 절반만 적고 오른쪽은 좌우 대칭으로 만듭니다. [a, b, t]는 a에서 b로 t만큼 간 자리입니다.
 */
import RAW from './face-points.json';

export type Pt = [number, number];
type At = number | [number, number, number];

/** 그림 얼굴의 점 468개. MediaPipe 기준 얼굴(canonical_face_model, Apache-2.0)을 앞에서 본 자리입니다 */
export const DRAWN_FACE = RAW as Pt[];

const PAIR = DRAWN_FACE.map(([x, y]) => {
  let best = 0;
  let d = Infinity;
  DRAWN_FACE.forEach(([a, b], i) => {
    const e = (a + x) ** 2 + (b - y) ** 2;
    if (e < d) [best, d] = [i, e];
  });
  return best;
});
const flip = (p: At): At => (typeof p === 'number' ? PAIR[p] : [PAIR[p[0]], PAIR[p[1]], p[2]]);
const both = <T>(half: At[], make: (path: At[]) => T): T[] => [make(half), make(half.map(flip))];
/** 가운데에서 시작해 가운데로 끝나는 절반을 닫힌 모양으로 잇습니다 */
const whole = (half: At[]) => [...half, ...half.slice(1, -1).reverse().map(flip)];
/** 가장자리에서 가운데로 오는 절반을 반대쪽 가장자리까지 잇습니다 */
const across = (half: At[]) => [...half, ...half.slice(0, -1).reverse().map(flip)];

export type Shape = { fill: At[]; holes?: At[][] } | { band: At[] } | { spot: At; r: number };
export type Move =
  | { kind: 'path'; at: At[]; thin?: boolean }
  | { kind: 'circle'; at: At; r: number; turn: 1 | -1 }
  | { kind: 'press'; at: At }
  | { kind: 'lash'; from: At; away: At };

export const OVAL = whole([10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152]);
const EYE: At[] = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
export const EYES = both(EYE, (p) => p);
export const BROWS = both([70, 63, 105, 66, 107, 55, 65, 52, 53, 46], (p) => p);
export const LIPS = whole([0, 37, 39, 40, 185, 61, 146, 91, 181, 84, 17]);
export const MOUTH = whole([13, 82, 81, 80, 191, 78, 95, 88, 178, 87, 14]);
export const NOSE_LINE = across([64, 98, 97, 2]);

export const ZONES = {
  cheeks: both([116, 117, 118, 119, 100, 142, 203, 206, 207, 187, 147, 123], (fill) => ({ fill })),
  forehead: [{ fill: whole([[10, 151, 0.2], [109, 108, 0.2], [67, 69, 0.2], [103, 104, 0.2], [54, 68, 0.4], [68, 63, 0.4], [104, 105, 0.6], [69, 66, 0.6], [108, 107, 0.6], [151, 9, 0.6]]) }],
  nose: [{ fill: whole([168, 193, 188, 174, 198, 49, 64, 98, 2]) }],
  chin: [{ fill: whole([18, 83, 204, 211, 140, 171, 175]) }],
  face: [{ fill: OVAL, holes: [...EYES, LIPS] }],
  lids: both([33, 246, 161, 160, 159, 158, 157, 173, 133, 190, 221, 222, 223, 224, 225, 113], (fill) => ({ fill })),
  lips: [{ fill: LIPS, holes: [MOUTH] }],
  noseWings: both([102], ([spot]) => ({ spot, r: 0.055 })),
  hairline: [{ band: across([[21, 71, 0.2], [54, 68, 0.2], [103, 104, 0.2], [67, 69, 0.2], [109, 108, 0.2], [10, 151, 0.2]]) }],
  jawline: [{ band: across([[132, 213, 0.2], [58, 138, 0.2], [172, 135, 0.2], [136, 169, 0.2], [150, 170, 0.2], [149, 140, 0.2], [176, 171, 0.2], [152, 175, 0.2]]) }],
} satisfies Record<string, Shape[]>;
export type ZoneName = keyof typeof ZONES;

const path = (half: At[], thin = false) => both(half, (at): Move => ({ kind: 'path', at, thin }));
const circle = (half: At, r: number): Move[] => [
  { kind: 'circle', at: half, r, turn: -1 },
  { kind: 'circle', at: flip(half), r, turn: 1 },
];
export const MOVES = {
  circles: [
    ...circle([50, 101, 0.35], 0.085),
    ...circle([104, 69, 0.4], 0.07),
    { kind: 'circle', at: [5, 4, 0.5], r: 0.05, turn: 1 },
    { kind: 'circle', at: [200, 199, 0.5], r: 0.055, turn: 1 },
  ],
  cheekOut: path([36, [50, 205, 0.1], [123, 137, 0.3]]),
  cheekHighOut: path([[119, 100, 0.5], [118, 117, 0.3], [116, 227, 0.3]]),
  cheekLowOut: path([206, [187, 207, 0.3], 177]),
  foreheadOut: path([108, [69, 104, 0.5], [68, 54, 0.3]]),
  chinOut: path([208, [211, 170, 0.4], [135, 169, 0.3], [172, 138, 0.3]]),
  press: [
    ...both([50], ([at]): Move => ({ kind: 'press', at })),
    { kind: 'press', at: 151 },
    { kind: 'press', at: 199 },
  ],
  lidOut: path([[157, 222, 0.5], [159, 223, 0.55], [161, 224, 0.5], [246, 113, 0.75]], true),
  lashes: [161, 159, 157].flatMap((i) => both([i, 145], ([from, away]): Move => ({ kind: 'lash', from, away }))),
  lipOut: [
    { kind: 'path', at: [13, 0], thin: true },
    { kind: 'path', at: [14, 17], thin: true },
    ...path([80, 40], true),
    ...path([88, 91], true),
  ],
} satisfies Record<string, Move[]>;
export type MoveName = keyof typeof MOVES;

export const spot = (pts: Pt[], p: At): Pt =>
  typeof p === 'number' ? pts[p] : [pts[p[0]][0] + (pts[p[1]][0] - pts[p[0]][0]) * p[2], pts[p[0]][1] + (pts[p[1]][1] - pts[p[0]][1]) * p[2]];
export const spots = (pts: Pt[], path: At[]) => path.map((p) => spot(pts, p));

/** 얼굴 크기. 고개를 돌려도 선 굵기가 크게 바뀌지 않도록 너비와 높이 가운데 큰 쪽을 씁니다 */
export const faceSize = (pts: Pt[]) => {
  const d = (a: number, b: number) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  return Math.max(d(234, 454), d(10, 152) * 0.85);
};
