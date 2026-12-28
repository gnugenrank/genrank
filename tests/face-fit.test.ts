// npx tsx tests/face-fit.test.ts — 사진의 점에 맞춰 얼굴형 바꾸기
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bend, fitFace, readFit } from '../lib/face-fit';

const raw = readFileSync('public/models/face-fit.bin');
const d = readFit(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer);
assert.equal(d.basis.length, d.shapes * d.count * 3);
assert.equal(d.points.length, 478);
assert.equal(d.pointMove.length, d.pointScale.length * 478 * 3);
assert.ok(Math.max(...d.creamAt) < d.count);

/** 아는 얼굴형을 far(m) 거리에서 turn만큼 돌려 찍은 점 */
function photo(shape: number[], turn: number, far: number) {
  return d.points.map((p, i) => {
    const [x, y, z] = [0, 1, 2].map((a) => p[a] + shape.reduce((s, v, k) => s + v * d.pointMove[(k * 478 + i) * 3 + a] * d.pointScale[k], 0));
    const [u, w] = [x * Math.cos(turn) + z * Math.sin(turn), z * Math.cos(turn) - x * Math.sin(turn)];
    const s = 1500 / (1 - w / far);
    return { x: 0.45 + (u * s) / 720, y: 0.5 - (y * s) / 960, z: (-w * s) / 720 };
  });
}
const gap = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(...Array.from(a, (v, i) => v - b[i]));

const shape = Array.from({ length: d.shapes }, (_, k) => (k < 8 ? [1.5, -1, 1, -1.5, 0.5, 1, -1, 0.5][k] : 0));
for (const [turn, far] of [[0, 0.5], [0.15, 0.4], [-0.15, 0.7]]) {
  const f = fitFace(d, photo(shape, turn, far), 720, 960);
  assert.ok(gap(f.shape, shape) < gap(new Array(d.shapes).fill(0), shape) * 0.5, `얼굴형을 되찾음: ${gap(f.shape, shape)}`);
  assert.ok(Math.abs(f.turn - (turn * 180) / Math.PI) < 3, `돌아간 정도: ${f.turn}`);
}
// 기본 얼굴을 찍으면 기본 얼굴이 나옴
assert.ok(Math.hypot(...fitFace(d, photo(new Array(d.shapes).fill(0), 0, 0.5), 720, 960).shape) < 0.3);
// 옆을 본 사진은 각도로 거를 수 있음
assert.ok(Math.abs(fitFace(d, photo(shape, 0.6, 0.5), 720, 960).turn) > 20);
// 크림과 피부가 같은 자리에서 움직임
const move = bend(d, shape, 0, d.count);
assert.ok(move.every(Number.isFinite) && Math.max(...move) < 0.03);
console.log('face-fit ok');
