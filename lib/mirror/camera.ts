/**
 * 카메라와 얼굴 인식을 켜는 코드. 브라우저에서만, (카메라 켜기)를 누른 뒤에만 부릅니다.
 * 영상과 얼굴 점은 이 기기의 메모리에서만 쓰고 저장하거나 보내지 않습니다.
 *
 * @mediapipe/tasks-vision은 0.10.35로 고정합니다. 이후 버전(확인한 것은 1.5.0)은 사용 통계를 구글로 보냅니다.
 * 버전을 바꾸면 public/mediapipe의 WASM 파일도 같은 버전으로 바꿔야 합니다.
 */
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

export type Problem = 'denied' | 'none' | 'busy' | 'unsupported' | 'inapp' | 'model' | 'lost';

export const PROBLEM: Record<Problem, { why: string; fix?: string }> = {
  denied: { why: '카메라 권한이 꺼져 있어요.', fix: '브라우저의 사이트 설정에서 카메라를 허용한 뒤 다시 켜 주세요.' },
  none: { why: '이 기기에서 카메라를 찾지 못했어요.', fix: '카메라를 연결했다면 다시 켜 주세요.' },
  busy: { why: '카메라를 켜지 못했어요.', fix: '카메라를 쓰는 다른 앱을 닫고 다시 켜 주세요.' },
  unsupported: { why: '이 브라우저에서는 거울 화면을 쓸 수 없어요.', fix: '최신 크롬이나 사파리에서 열어 주세요.' },
  inapp: { why: '앱 안의 브라우저에서는 카메라를 켜지 못할 수 있어요.', fix: '메뉴에서 크롬이나 사파리로 열어 주세요.' },
  model: { why: '얼굴을 찾는 기능을 불러오지 못했어요.', fix: '인터넷 연결을 확인하고 다시 켜 주세요.' },
  lost: { why: '카메라 연결이 끊겼어요.', fix: '카메라를 확인하고 다시 켜 주세요.' },
};

/** 카카오톡, 네이버, 인스타그램처럼 앱 안에서 열린 브라우저 */
export const isInApp = () => /KAKAOTALK|NAVER\(inapp|DaumApps|Instagram|FBAN|FBAV|FB_IAB|\bLine\/|everytimeApp|; wv\)/i.test(navigator.userAgent);

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia || typeof WebAssembly === 'undefined') throw isInApp() ? 'inapp' : 'unsupported';
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw 'none' satisfies Problem;
    if (isInApp()) throw 'inapp' satisfies Problem;
    throw (name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'busy') satisfies Problem;
  }
}

export async function openLandmarker(): Promise<FaceLandmarker> {
  try {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    if (!(await FilesetResolver.isSimdSupported())) throw 'unsupported' satisfies Problem;
    const files = { wasmLoaderPath: '/mediapipe/vision_wasm_internal.js', wasmBinaryPath: '/mediapipe/vision_wasm_internal.wasm' };
    const make = (delegate: 'GPU' | 'CPU') =>
      FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
      });
    return await make('GPU').catch(() => make('CPU'));
  } catch (e) {
    throw e === 'unsupported' ? e : ('model' satisfies Problem);
  }
}

export const closeStream = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
