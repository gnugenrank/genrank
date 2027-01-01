'use client';
/**
 * 얼굴에 크림이 한 겹씩 쌓이는 3D 장면. 버튼을 누른 뒤에만 불러옵니다(Layers.tsx).
 * 두께는 실제 비율입니다. 얼굴 모델의 단위가 m라서, 계산한 mm만큼 그대로 띄웁니다.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { bend, type FitData } from '@/lib/face-fit';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type Face = { skin: THREE.Mesh; eyes: THREE.Mesh; at: Float32Array; grow: Float32Array; index: THREE.BufferAttribute };

export async function parseFace(file: ArrayBuffer): Promise<Face> {
  const { scene } = await new GLTFLoader().parseAsync(file, '');
  const mesh = (name: string) => {
    const m = scene.getObjectByName(name) as THREE.Mesh | undefined;
    if (!m?.isMesh) throw new Error(`face.glb에 ${name}이 없음`);
    return m;
  };
  const cream = mesh('cream');
  const p = cream.geometry.getAttribute('position');
  const at = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) at.set([p.getX(i) * cream.scale.x, p.getY(i) * cream.scale.y, p.getZ(i) * cream.scale.z], i * 3);
  return { skin: mesh('skin'), eyes: mesh('eyes'), at, grow: cream.geometry.getAttribute('_grow').array as Float32Array, index: cream.geometry.index! };
}

/** 기본 얼굴을 사진에 맞춘 얼굴형으로 바꾼 새 얼굴 */
export function reshape(face: Face, data: FitData, shape: ArrayLike<number>): Face {
  const move = bend(data, shape, 0, data.count);
  let from = 0;
  const change = (m: THREE.Mesh) => {
    const p = m.geometry.getAttribute('position');
    const at = new Float32Array(p.count * 3);
    for (let i = 0; i < at.length; i++) at[i] = p.getComponent((i / 3) | 0, i % 3) * m.scale.x + move[from * 3 + i];
    from += p.count;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setIndex(m.geometry.index);
    g.computeVertexNormals();
    return new THREE.Mesh(g);
  };
  const [skin, eyes] = [change(face.skin), change(face.eyes)];
  const at = face.at.slice();
  data.creamAt.forEach((v, i) => {
    for (let a = 0; a < 3; a++) at[i * 3 + a] += move[v * 3 + a];
  });
  return { ...face, skin, eyes, at };
}

/** 셰이더에 넘기는 겹의 수. 화면에서 고를 수 있는 통 수보다 작으면 안 됩니다 */
export const MAX_LAYERS = 6;
/** 한 겹이 쌓이는 시간(초). 다 쌓이는 데 3초를 넘기지 않습니다 */
const pace = (n: number) => Math.min(0.75, 2.8 / n);
const LIMIT = 1.3;

type Props = { face: Face; /** 겹마다 여기까지의 두께(mm) */ tops: number[]; still: boolean; /** 처음 보여 줄 방향(라디안) */ start: number; onLayer: (n: number) => void; onLost: () => void };

function Head({ face, tops, still, start, onLayer, drag }: Omit<Props, 'onLost'> & { drag: RefObject<{ turn: number; touched: boolean }> }) {
  const invalidate = useThree((s) => s.invalidate);
  const spin = useRef<THREE.Group>(null);
  const time = useRef(0);
  const told = useRef(-1);
  const { cream, material, plaster } = useMemo(() => {
    const cream = new THREE.BufferGeometry();
    cream.setAttribute('position', new THREE.BufferAttribute(face.at.slice(), 3));
    cream.setAttribute('high', new THREE.BufferAttribute(new Float32Array(face.at.length / 3), 1));
    cream.setIndex(face.index);
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const uTops = { value: new Array(MAX_LAYERS).fill(1e6) };
    material.userData.tops = uTops;
    // 높이로 몇 번째 겹인지 정해 두 가지 흰색을 번갈아 칠합니다. 가장자리의 비탈에서 겹이 줄무늬로 보입니다
    material.onBeforeCompile = (s) => {
      s.uniforms.uTops = uTops;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float high;\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = high;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uTops[${MAX_LAYERS}];\nvarying float vHigh;`)
        .replace('#include <color_fragment>', `#include <color_fragment>\nif (vHigh < 0.02) discard;\nfloat n = 0.0;\nfor (int i = 0; i < ${MAX_LAYERS}; i++) n += step(uTops[i] + 0.01, vHigh);\ndiffuseColor.rgb = mix(vec3(1.0, 0.985, 0.955), vec3(0.93, 0.90, 0.85), mod(n, 2.0));`);
    };
    return { cream, material, plaster: new THREE.MeshStandardMaterial({ color: '#a89d95', roughness: 0.85, side: THREE.DoubleSide }) };
  }, [face]);
  useEffect(() => () => [cream, material, plaster].forEach((x) => x.dispose()), [cream, material, plaster]);

  const set = (mm: number) => {
    const pos = cream.getAttribute('position') as THREE.BufferAttribute;
    const high = cream.getAttribute('high') as THREE.BufferAttribute;
    for (let i = 0; i < pos.array.length; i++) pos.array[i] = face.at[i] + (face.grow[i] * mm) / 1000;
    for (let i = 0; i < high.count; i++) high.array[i] = mm * Math.hypot(face.grow[i * 3], face.grow[i * 3 + 1], face.grow[i * 3 + 2]);
    pos.needsUpdate = high.needsUpdate = true;
    cream.computeVertexNormals();
  };

  useEffect(() => {
    time.current = still ? 1e3 : 0;
    told.current = -1;
    (material.userData.tops as { value: number[] }).value.forEach((_, i, a) => (a[i] = tops[i] ?? 1e6));
    invalidate();
  }, [tops, still, material, invalidate]);

  useFrame((_, dt) => {
    const each = pace(tops.length);
    const end = each * tops.length;
    const moving = time.current < end;
    // 멈춰 있다가 다시 그리면 dt가 커서, 한 번에 건너뛰지 않게 줄입니다
    time.current += Math.min(dt, 0.05);
    const n = Math.min(tops.length - 1, Math.floor(time.current / each));
    const k = Math.min(1, (time.current - n * each) / (each * 0.7));
    const from = tops[n - 1] ?? 0;
    if (moving || told.current < 0) set(from + (tops[n] - from) * (1 - (1 - k) ** 3));
    if (told.current !== n) onLayer((told.current = n));
    const g = spin.current!;
    const to = drag.current.turn;
    const left = to - g.rotation.y;
    g.rotation.y = still || Math.abs(left) < 0.002 ? to : g.rotation.y + left * (1 - Math.exp(-Math.min(dt, 0.05) * (drag.current.touched ? 18 : 2.6)));
    // 얼굴 앞쪽을 축으로 돌면 뒤통수가 한쪽으로 쏠려서, 그만큼 되돌립니다
    g.position.x = 0.07 * Math.sin(g.rotation.y);
    if (moving || g.rotation.y !== to) invalidate();
  });

  return (
    <group ref={spin} rotation-y={still ? start : 0}>
      <mesh geometry={face.skin.geometry} scale={face.skin.scale} material={plaster} />
      <mesh geometry={face.eyes.geometry} scale={face.eyes.scale} material={plaster} />
      <mesh geometry={cream} material={material} frustumCulled={false} />
    </group>
  );
}

export function FaceScene({ onLost, ...props }: Props) {
  const drag = useRef({ turn: props.start, touched: false });
  const draw = useRef<() => void>(() => {});
  const last = useRef<number | null>(null);
  // 장면을 닫을 때도 그래픽 연결이 끊겼다는 신호가 오므로, 열려 있을 때만 고장으로 봅니다
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const turn = (by: number) => {
    drag.current = { turn: Math.max(-LIMIT, Math.min(LIMIT, drag.current.turn + by)), touched: true };
    draw.current();
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="얼굴 돌려 보기"
      aria-valuemin={-75}
      aria-valuemax={75}
      aria-valuenow={Math.round((props.start * 180) / Math.PI)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key];
        if (!by) return;
        e.preventDefault();
        turn(by);
        e.currentTarget.setAttribute('aria-valuenow', String(Math.round((drag.current.turn * 180) / Math.PI)));
      }}
      onPointerDown={(e) => {
        last.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (last.current === null) return;
        turn((e.clientX - last.current) * 0.009);
        last.current = e.clientX;
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
      style={{ width: '100%', height: '100%', cursor: 'grab', touchAction: 'pan-y' }}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ fov: 24, position: [0, 0, 0.66], near: 0.1, far: 3 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={(s) => {
          draw.current = s.invalidate;
          s.gl.domElement.addEventListener('webglcontextlost', () => alive.current && onLost(), { once: true });
        }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[-2.2, 1.6, 1.4]} intensity={2.4} />
        <directionalLight position={[2.5, 0.4, 1.5]} intensity={0.55} />
        <Head {...props} drag={drag} />
      </Canvas>
    </div>
  );
}
