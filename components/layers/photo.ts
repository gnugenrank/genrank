/**
 * 사진에서 얼굴 점을 찾아 얼굴형을 맞춥니다. 사진을 고른 뒤에만 부르고, 사진은 이 기기의 메모리에서만 쓰고 버립니다.
 * MediaPipe 파일(public/mediapipe)은 0.10.35입니다. 더 새 버전은 사용 통계를 구글로 보내서 올리지 않습니다.
 */
import { fitFace, readFit, type FitData, type Point } from '@/lib/face-fit';

export const PROBLEM = {
  load: '얼굴을 찾는 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 골라 주세요.',
  open: '이 사진은 열 수 없어요. JPG나 PNG 사진으로 골라 주세요.',
  none: '얼굴을 찾지 못했어요. 밝은 곳에서 얼굴이 크게 나온 사진으로 골라 주세요.',
  many: '얼굴이 여러 개예요. 혼자 나온 사진으로 골라 주세요.',
  side: '얼굴이 돌아가 있어요. 정면을 본 사진으로 골라 주세요.',
};
export type Problem = keyof typeof PROBLEM;
export class PhotoError extends Error {
  constructor(readonly why: Problem) {
    super(why);
  }
}

type Finder = { detect: (c: HTMLCanvasElement) => { faceLandmarks: Point[][] } };
let ready: Promise<[Finder, FitData]> | null = null;

async function load(): Promise<[Finder, FitData]> {
  // 묶지 않고 그대로 받는 파일이라 주소로 불러옵니다
  const at = '/mediapipe/vision_bundle.mjs';
  const finder = import(/* turbopackIgnore: true */ /* webpackIgnore: true */ at).then(({ FaceLandmarker }) =>
    FaceLandmarker.createFromOptions(
      { wasmLoaderPath: '/mediapipe/vision_wasm_internal.js', wasmBinaryPath: '/mediapipe/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 2 },
    ),
  );
  const fit = fetch('/models/face-fit.bin').then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.arrayBuffer();
  });
  const [f, file] = await Promise.all([finder, fit]);
  return [f, readFit(file)];
}

export async function shapeFromPhoto(file: File) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new PhotoError('open');
  });
  const small = Math.min(1, 1280 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * small);
  canvas.height = Math.round(picture.height * small);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  try {
    const [finder, data] = await (ready ??= load()).catch(() => {
      ready = null;
      throw new PhotoError('load');
    });
    const faces = finder.detect(canvas).faceLandmarks;
    if (!faces.length) throw new PhotoError('none');
    if (faces.length > 1) throw new PhotoError('many');
    const fit = fitFace(data, faces[0], canvas.width, canvas.height);
    if (Math.abs(fit.turn) > 20 || Math.abs(fit.nod) > 25) throw new PhotoError('side');
    return { shape: fit.shape, data };
  } finally {
    canvas.width = canvas.height = 0;
  }
}
