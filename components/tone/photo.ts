/**
 * 사진을 화소로 읽고 얼굴에서 잴 자리를 찾습니다. /tone과 /tone/backtest가 함께 씁니다.
 * 사진은 이 기기 안에서만 다룹니다. 내려받는 것은 얼굴 메시 모델 파일뿐입니다.
 */
import { findSkinOval, guideOval, guideRegions, landmarkRegions, ovalRegions, withFoundLips, type Regions } from '@/lib/tone';

export type Photo = { data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number };
export type Found = {
  regions: Regions;
  /** 얼굴 메시로 찾았는지. false면 대략 잡은 자리라 사용자가 고칠 수 있게 합니다 */
  face: boolean;
  /** mesh: 얼굴 메시. skin: 피부색으로 대략 잡음. guide: 가운데 안내선 */
  by: 'mesh' | 'skin' | 'guide';
};

export const MAX_SIDE = 720;
const MODEL_TIMEOUT_MS = 8_000;
/** @react-three/drei가 쓰는 것과 같은 버전이라 패키지가 하나만 설치됩니다 */
const TASKS_VERSION = '0.10.17';
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}/wasm`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/** 긴 쪽이 MAX_SIDE를 넘지 않게 줄인 크기 */
export const fit = (w: number, h: number) => {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  return [Math.round(w * k), Math.round(h * k)] as const;
};

type Landmarker = { detect: (image: HTMLCanvasElement) => { faceLandmarks: { x: number; y: number }[][] } };
let landmarker: Promise<Landmarker> | null = null;
/** 얼굴 메시 모델. 처음 쓸 때 한 번만 받습니다. 실패하면 다음에 다시 시도합니다. */
function loadLandmarker(): Promise<Landmarker> {
  landmarker ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks(WASM_URL);
    return FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL_URL }, runningMode: 'IMAGE', numFaces: 1 });
  })().catch((e) => {
    landmarker = null;
    throw e;
  });
  return landmarker;
}
const timeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/** 사진 파일을 화소로 읽습니다. 읽지 못하면 오류를 던집니다. */
export async function readPhoto(file: Blob): Promise<Photo> {
  const bmp = await createImageBitmap(file);
  const [w, h] = fit(bmp.width, bmp.height);
  const off = document.createElement('canvas');
  [off.width, off.height] = [w, h];
  const ctx = off.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

/**
 * 얼굴에서 잴 자리. 얼굴 메시를 먼저 쓰고, 모델을 받지 못하거나 얼굴을 찾지 못하면 피부색으로 얼굴 자리를 대략 잡습니다.
 * 그것도 안 되면 안내선(가운데 타원) 기준입니다.
 */
export async function findRegions({ data, w, h }: Photo): Promise<Found> {
  try {
    const off = document.createElement('canvas');
    [off.width, off.height] = [w, h];
    off.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0);
    const found = (await timeout(loadLandmarker(), MODEL_TIMEOUT_MS)).detect(off).faceLandmarks[0];
    const regions = found ? landmarkRegions(found, w, h) : null;
    if (regions) return { regions, face: true, by: 'mesh' };
  } catch {
    /* 아래에서 안내선 기준으로 */
  }
  const oval = findSkinOval(data, w, h);
  if (oval) return { regions: withFoundLips(data, w, h, oval, ovalRegions(oval)), face: false, by: 'skin' };
  return { regions: withFoundLips(data, w, h, guideOval(w, h), guideRegions(w, h)), face: false, by: 'guide' };
}
