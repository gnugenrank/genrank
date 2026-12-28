/**
 * 사진에서 찾은 얼굴 점(MediaPipe)에 맞춰 GNM 얼굴형을 바꿉니다. 브라우저 안에서만 셉니다.
 * 얼굴 방향, 크기를 맞추는 일과 얼굴형을 맞추는 일을 번갈아 합니다. 사진에서는 깊이를 믿기 어려워 가로세로만 봅니다.
 * 값은 scripts/face/build_face.py가 만든 face-fit.bin에서 읽습니다.
 */
type Info = { shapes: number; count: number; cream: number; scale: number[]; /** 점마다 [x, y, z, 흔들리는 정도(mm)] */ points: [number, number, number, number][]; pointScale: number[] };
export type FitData = Info & { basis: Int8Array; creamAt: Uint16Array; /** 얼굴형 값마다 점이 움직이는 정도. shapes개 뒤의 것은 얼굴형과 상관없이 함께 흔들리는 모양 */ pointMove: Int8Array };
export type Point = { x: number; y: number; z: number };

export function readFit(file: ArrayBuffer): FitData {
  const n = new DataView(file).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Info;
  const even = (v: number) => Math.ceil(v / 4) * 4;
  const size = info.shapes * info.count * 3;
  const creamFrom = 4 + n + even(size);
  return {
    ...info,
    basis: new Int8Array(file, 4 + n, size),
    creamAt: new Uint16Array(file, creamFrom, info.cream),
    pointMove: info.points ? new Int8Array(file, creamFrom + even(info.cream * 2), info.pointScale.length * info.points.length * 3) : new Int8Array(),
  };
}

/** 표정에 따라 움직이는 입, 눈썹, 눈꺼풀은 덜 믿습니다 */
const LOOSE = new Set(
  '0 11 12 13 14 15 16 17 37 38 39 40 41 42 61 62 72 73 74 76 77 78 80 81 82 84 85 86 87 88 89 90 91 95 96 146 178 179 180 181 183 184 185 191 267 268 269 270 271 272 291 292 302 303 304 306 307 308 310 311 312 314 315 316 317 318 319 320 321 324 325 375 402 403 404 405 407 408 409 415 46 52 53 55 63 65 66 70 105 107 276 282 283 285 293 295 296 300 334 336 145 153 154 158 159 160 144 163 157 161 374 380 381 385 386 387 373 390 384 388'
    .split(' ')
    .map(Number),
);
const weight = (i: number) => (i >= 468 ? 0 : LOOSE.has(i) ? 0.3 : 1);

/** 얼굴형을 얼마나 조심스럽게 바꿀지. 크면 기본 얼굴에 가까워집니다 */
export const HOLD = 1;
/** 카메라까지 거리(m)의 역수. 셀카는 50cm쯤에서 찍는다고 봅니다. 가까울수록 코가 커 보이는 것을 이것으로 풉니다 */
const NEAR = 2;
const NEAR_SPREAD = 0.6;
/** 얼굴형 값 하나가 바뀔 수 있는 끝 */
const LIMIT = 3;

function solve(a: Float64Array, b: Float64Array, n: number) {
  // 대칭 양의 정부호 행렬이라 콜레스키로 풉니다
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = a[i * n + j];
      for (let k = 0; k < j; k++) s -= a[i * n + k] * a[j * n + k];
      a[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / a[j * n + j];
    }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) b[i] -= a[i * n + k] * b[k];
    b[i] /= a[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) b[i] -= a[k * n + i] * b[k];
    b[i] /= a[i * n + i];
  }
  return b;
}

/** 두 점 묶음을 겹치는 크기, 회전(행 우선 3x3), 이동. 회전은 Horn의 사원수 방법으로 구합니다 */
export function align(from: Float64Array, to: Float64Array, w: Float64Array) {
  const n = w.length;
  const cf = [0, 0, 0];
  const ct = [0, 0, 0];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += w[i];
    for (let k = 0; k < 3; k++) {
      cf[k] += w[i] * from[i * 3 + k];
      ct[k] += w[i] * to[i * 3 + k];
    }
  }
  for (let k = 0; k < 3; k++) {
    cf[k] /= sum;
    ct[k] /= sum;
  }
  const m = new Float64Array(9);
  let power = 0;
  for (let i = 0; i < n; i++)
    for (let a = 0; a < 3; a++) {
      const f = from[i * 3 + a] - cf[a];
      power += w[i] * f * f;
      for (let b = 0; b < 3; b++) m[a * 3 + b] += w[i] * f * (to[i * 3 + b] - ct[b]);
    }
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = m;
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, yy - xx - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, zz - xx - yy],
  ];
  // 가장 큰 고윳값의 벡터: 모두 양수가 되게 밀어 놓고 거듭 곱합니다
  const push = Math.max(...N.map((r) => r.reduce((s, v) => s + Math.abs(v), 0)));
  let q = [1, 0.01, 0.01, 0.01];
  for (let t = 0; t < 300; t++) {
    const p = N.map((r, i) => r.reduce((s, v, j) => s + v * q[j], push * q[i]));
    const l = Math.hypot(...p);
    q = p.map((v) => v / l);
  }
  const [a, b, c, d] = q;
  const r = [a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c), 2 * (b * c + a * d), a * a - b * b + c * c - d * d, 2 * (c * d - a * b), 2 * (b * d - a * c), 2 * (c * d + a * b), a * a - b * b - c * c + d * d];
  let hit = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) hit += r[i * 3 + j] * m[j * 3 + i];
  const s = hit / power;
  return { s, r, t: [0, 1, 2].map((i) => ct[i] - s * (r[i * 3] * cf[0] + r[i * 3 + 1] * cf[1] + r[i * 3 + 2] * cf[2])) };
}

/** 회전 r에 작은 회전 v(라디안)를 더합니다 */
function turnBy(v: ArrayLike<number>, r: number[]) {
  const a = Math.hypot(v[0], v[1], v[2]);
  if (a < 1e-12) return r;
  const [x, y, z] = [v[0] / a, v[1] / a, v[2] / a];
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const e = 1 - c;
  const m = [c + x * x * e, x * y * e - z * s, x * z * e + y * s, y * x * e + z * s, c + y * y * e, y * z * e - x * s, z * x * e - y * s, z * y * e + x * s, c + z * z * e];
  return [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => m[i * 3] * r[j] + m[i * 3 + 1] * r[3 + j] + m[i * 3 + 2] * r[6 + j]));
}

/** 얼굴이 옆이나 위아래로 돌아간 정도(도) */
export type Fit = { shape: Float64Array; /** 카메라까지 거리(m)의 역수 */ near: number; turn: number; nod: number };

/** 점은 MediaPipe가 준 그대로(0~1, y는 아래로), width와 height는 사진 크기 */
export function fitFace(d: FitData, found: Point[], width: number, height: number, hold = HOLD): Fit {
  const ids = d.points.flatMap((_, i) => (found[i] && weight(i) ? [i] : []));
  const n = ids.length;
  const K = d.pointScale.length;
  const to = new Float64Array(n * 3);
  const base = new Float64Array(n * 3);
  const w = new Float64Array(n);
  const B = new Float64Array(n * 3 * K);
  ids.forEach((id, i) => {
    const [x, y, z, shake] = d.points[id];
    w[i] = weight(id) / (1 + shake * shake);
    // z는 x와 같은 자로 재고, 가까울수록 작습니다
    to.set([found[id].x * width, -found[id].y * height, -found[id].z * width], i * 3);
    base.set([x, y, z], i * 3);
    for (let k = 0; k < K; k++) for (let a = 0; a < 3; a++) B[(i * 3 + a) * K + k] = d.pointMove[(k * d.points.length + id) * 3 + a] * d.pointScale[k];
  });
  // 처음 자세는 MediaPipe의 깊이까지 써서 어림하고, 그다음부터는 사진의 가로세로만 씁니다
  const first = align(base, to, w);
  let r = first.r;
  let [s, tx, ty] = [first.s, first.t[0], first.t[1]];
  let near = NEAR;
  let shape = new Float64Array(K);
  // 바꾸는 값: 회전 3, 크기, 이동 2, 가까움, 얼굴형 K
  const P = 7 + K;
  for (let round = 0; round < 10; round++) {
    const A = new Float64Array(P * P);
    const y = new Float64Array(P);
    const g = [new Float64Array(P), new Float64Array(P)];
    const p = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) {
        p[a] = base[i * 3 + a];
        for (let k = 0; k < K; k++) p[a] += B[(i * 3 + a) * K + k] * shape[k];
      }
      const q = [0, 1, 2].map((a) => r[a * 3] * p[0] + r[a * 3 + 1] * p[1] + r[a * 3 + 2] * p[2]);
      const m = 1 / (1 - near * q[2]);
      for (let a = 0; a < 2; a++) {
        const miss = (to[i * 3 + a] - (a ? ty : tx)) / s - q[a] * m;
        // 자리(x, y, z)가 조금 움직일 때 사진에서 움직이는 정도
        const dz = q[a] * m * m * near;
        const by = (v0: number, v1: number, v2: number) => (a ? v1 : v0) * m + v2 * dz;
        const G = g[a];
        G[0] = by(0, -q[2], q[1]);
        G[1] = by(q[2], 0, -q[0]);
        G[2] = by(-q[1], q[0], 0);
        G[3] = q[a] * m;
        G[4] = a ? 0 : 1;
        G[5] = a ? 1 : 0;
        G[6] = q[a] * m * m * q[2];
        for (let k = 0; k < K; k++) {
          const at = i * 3 * K + k;
          const [b0, b1, b2] = [B[at], B[at + K], B[at + 2 * K]];
          G[7 + k] = by(r[0] * b0 + r[1] * b1 + r[2] * b2, r[3] * b0 + r[4] * b1 + r[5] * b2, r[6] * b0 + r[7] * b1 + r[8] * b2);
        }
        for (let k = 0; k < P; k++) {
          const v = w[i] * G[k] * 1e6;
          y[k] += v * miss;
          for (let l = 0; l <= k; l++) A[k * P + l] += v * G[l];
        }
      }
    }
    for (let k = 0; k < P; k++) A[k * P + k] += 1e-6;
    for (let k = 0; k < K; k++) {
      A[(7 + k) * P + 7 + k] += hold;
      y[7 + k] -= hold * shape[k];
    }
    // 가까움도 흔한 셀카 거리에서 크게 벗어나지 않게 잡아 둡니다
    A[6 * P + 6] += hold / NEAR_SPREAD ** 2;
    y[6] += (hold * (NEAR - near)) / NEAR_SPREAD ** 2;
    const d1 = solve(A, y, P);
    r = turnBy(d1, r);
    // 이동은 바뀐 크기로 다시 화소로 돌립니다
    tx += d1[4] * s;
    ty += d1[5] * s;
    s *= 1 + d1[3];
    near = Math.max(0, Math.min(4, near + d1[6]));
    shape = shape.map((v, k) => Math.max(-LIMIT, Math.min(LIMIT, v + d1[7 + k]))) as Float64Array<ArrayBuffer>;
  }
  const deg = 180 / Math.PI;
  return { shape: shape.slice(0, d.shapes), near, turn: Math.asin(Math.max(-1, Math.min(1, r[2]))) * deg, nod: Math.atan2(-r[5], r[8]) * deg };
}

/** 얼굴형만큼 옮긴 자리. from번째부터 length개의 꼭짓점 */
export function bend(d: FitData, shape: ArrayLike<number>, from: number, length: number) {
  const out = new Float32Array(length * 3);
  for (let k = 0; k < d.shapes; k++) {
    const v = shape[k] * d.scale[k];
    const at = (k * d.count + from) * 3;
    for (let j = 0; j < out.length; j++) out[j] += d.basis[at + j] * v;
  }
  return out;
}
