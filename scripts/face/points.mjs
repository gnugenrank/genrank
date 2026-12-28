/**
 * 얼굴형을 아는 GNM 얼굴 300개를 사진처럼 그려 MediaPipe에 보여 주고, 찾은 점을 .harness/faces.json에 적습니다.
 * learn_points.py가 이것으로 점의 자리와 MediaPipe의 버릇(특징적인 얼굴도 평균에 가깝게 찍는 것)을 배웁니다.
 *
 *   python scripts/face/build_face.py <head> <body>   얼굴형 값 만들기
 *   node scripts/face/points.mjs                      얼굴 300개에서 점 찾기
 *   python scripts/face/learn_points.py               점의 자리와 버릇을 배워 points.npz에 적기
 *   python scripts/face/build_face.py <head> <body>   배운 것까지 담아 다시 만들기
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../..');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPE = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
const z = (ms) => new Promise((r) => setTimeout(r, ms));

const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { FaceLandmarker } from '/public/mediapipe/vision_bundle.mjs';
const { scene: model } = await new GLTFLoader().loadAsync('/public/models/face.glb');
const read = (name) => { const m = model.getObjectByName(name), p = m.geometry.getAttribute('position'); return { at: Array.from({ length: p.count * 3 }, (_, i) => p.getComponent((i / 3) | 0, i % 3) * m.scale.x), index: [...m.geometry.index.array] }; };
const skin = read('skin'), eyes = read('eyes'), n = skin.at.length / 3;
window.base = [...skin.at, ...eyes.at];
const tri = [...skin.index, ...eyes.index.map((i) => i + n)];
const finder = await FaceLandmarker.createFromOptions({ wasmLoaderPath: '/public/mediapipe/vision_wasm_internal.js', wasmBinaryPath: '/public/mediapipe/vision_wasm_internal.wasm' }, { baseOptions: { modelAssetPath: '/public/mediapipe/face_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1 });
const W = 720, H = 960;
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(W, H); document.body.style.margin = 0; gl.domElement.style.zoom = 0.6; document.body.append(gl.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#c9ced3');
scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a70', 2)); const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(-1, 1.4, 2); scene.add(sun);
const geo = new THREE.BufferGeometry(); geo.setIndex(tri);
const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })); scene.add(mesh);
/** 화면의 점이 닿는 삼각형과 그 안의 자리. 삼각형마다 화면에 놓인 모습으로 견줍니다 */
const touch = (at, cam, points) => {
  const v = new THREE.Vector3(), s = new Float32Array(at.length);
  for (let i = 0; i < at.length; i += 3) { v.set(at[i], at[i + 1], at[i + 2]).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse); const d = -v.z; v.applyMatrix4(cam.projectionMatrix); s[i] = v.x; s[i + 1] = v.y; s[i + 2] = d; }
  return points.map((q) => { const x = q.x * 2 - 1, y = 1 - q.y * 2; let best = null, depth = Infinity;
    for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
      if ((s[a] > x && s[b] > x && s[c] > x) || (s[a] < x && s[b] < x && s[c] < x) || (s[a + 1] > y && s[b + 1] > y && s[c + 1] > y)) continue;
      const D = (s[b + 1] - s[c + 1]) * (s[a] - s[c]) + (s[c] - s[b]) * (s[a + 1] - s[c + 1]);
      const u = ((s[b + 1] - s[c + 1]) * (x - s[c]) + (s[c] - s[b]) * (y - s[c + 1])) / D, w = ((s[c + 1] - s[a + 1]) * (x - s[c]) + (s[a] - s[c]) * (y - s[c + 1])) / D;
      if (!(u >= 0 && w >= 0 && u + w <= 1)) continue;
      const d = u * s[a + 2] + w * s[b + 2] + (1 - u - w) * s[c + 2]; if (d < depth) [depth, best] = [d, [a / 3, b / 3, c / 3, u, w, 1 - u - w]]; }
    return best; });
};
const paint = await (await fetch('/scripts/face/paint.json')).json();
window.look = ({ at, turn = 0, nod = 0, far = 0.55, tone = '#d9a98c', hits = false }) => {
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const c = new THREE.Color(tone), skinC = [c.r, c.g, c.b], col = new Float32Array(at.length).fill(1);
  for (let i = 0; i < n; i++) col.set(skinC, i * 3);
  for (const [part, color] of [['lip', '#a5584f'], ['brow', '#33261f'], ['iris', '#3a2417'], ['pupil', '#050505']]) { const k = new THREE.Color(color); for (const i of paint[part]) col.set([k.r, k.g, k.b], i * 3); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  mesh.rotation.set(nod, turn, 0); mesh.updateMatrixWorld();
  const cam = new THREE.PerspectiveCamera(2 * Math.atan(0.19 / far) * 180 / Math.PI, W / H, 0.05, 5); cam.position.z = far; cam.updateMatrixWorld(); gl.render(scene, cam);
  const p = finder.detect(gl.domElement).faceLandmarks[0]; if (!p) return null;
  const out = { points: p.map((q) => [q.x, q.y, q.z]), width: W, height: H };
  if (hits) out.hits = touch(at, cam, p);
  return out;
};
window.ready = true;
</script>`;

/** 얼굴을 그리고 점을 찾는 크롬을 켭니다. look({at, turn, ...})로 씁니다 */
export async function openFaces() {
  const server = createServer((q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (path === '/') return r.setHeader('content-type', 'text/html'), r.end(PAGE);
    const file = resolve(ROOT, `.${path}`);
    if (!/^\/(node_modules\/three|public|scripts\/face)\//.test(path) || !file.startsWith(ROOT)) return (r.statusCode = 404), r.end();
    try { const data = readFileSync(file); r.setHeader('content-type', TYPE[extname(file)] ?? 'application/octet-stream'); r.end(data); } catch { r.statusCode = 404; r.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const profile = mkdtempSync(join(tmpdir(), 'faces-'));
  const kid = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9399', `--user-data-dir=${profile}`, '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
  let list; for (let i = 0; i < 100 && !list?.length; i++) { try { list = (await (await fetch('http://127.0.0.1:9399/json')).json()).filter((t) => t.type === 'page' && t.url.startsWith('http')); } catch { /* 아직 켜지는 중 */ } await z(150); }
  const ws = new WebSocket(list[0].webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); wait.get(m.id)?.(m); wait.delete(m.id); };
  const send = (method, params) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => { const { result: r } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  for (let i = 0; !(await ev('!!window.ready')); i++) { if (i > 200) throw new Error('얼굴 인식이 켜지지 않음'); await z(150); }
  return {
    base: await ev('window.base'),
    look: (o) => ev(`window.look(${JSON.stringify(o)})`),
    shot: async (file) => writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')),
    close: async () => { ws.close(); kid.kill(); server.close(); await z(500); try { rmSync(profile, { recursive: true, force: true }); } catch { /* 임시 폴더에 남습니다 */ } },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { bend, readFit } = await import('../../lib/face-fit.ts');
  const raw = readFileSync(join(ROOT, 'public/models/face-fit.bin'));
  const fit = readFit(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const f = await openFaces();
  // 다시 만들어도 같은 값이 나오게 정해진 무작위 수를 씁니다
  let seed = 7;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
  const faces = [];
  try {
    for (let k = 0; k < 300; k++) {
      const shape = Array.from({ length: fit.shapes }, () => Math.max(-2.5, Math.min(2.5, normal())));
      const move = bend(fit, shape, 0, fit.count);
      const at = f.base.map((v, i) => v + move[i]);
      const [turn, nod, far] = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24, 0.4 + rand() * 0.3];
      const r = await f.look({ at, turn, nod, far, hits: k < 60 });
      if (r) faces.push({ shape, turn, nod, far, at: r.points.map((p) => p.map((v) => +v.toFixed(5))), hits: r.hits?.map((h) => h && [0, 1, 2].map((a) => h[3] * f.base[h[0] * 3 + a] + h[4] * f.base[h[1] * 3 + a] + h[5] * f.base[h[2] * 3 + a])) });
    }
  } finally { await f.close(); }
  mkdirSync(join(ROOT, '.harness'), { recursive: true });
  writeFileSync(join(ROOT, '.harness/faces.json'), JSON.stringify({ faces, base: f.base }));
  console.log(`얼굴 ${faces.length}개에서 점을 찾음`);
}
