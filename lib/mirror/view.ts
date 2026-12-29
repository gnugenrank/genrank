/** 영상이나 얼굴 그림을 화면 상자 어디에, 얼마나 크게 놓을지 정하고, 떨리는 얼굴 점을 고르게 합니다. */
import { faceSize, spot, type Pt } from './face';

export type Zoom = 'brow' | 'eye' | 'lips';
/** 화면에서 보이는 쪽. 거울이라서 왼쪽은 내 왼쪽 눈입니다 */
export type Side = 'left' | 'right';
type Size = { w: number; h: number };
/** 그림의 점 p는 화면 상자의 p * k + (x, y)에 놓입니다 */
export type View = { k: number; x: number; y: number };

/** 거울은 상자를 가득 채우고, 얼굴 그림은 다 보이게 아래에 붙입니다 */
export function wholeView(box: Size, src: Size, fill: boolean): View {
  const k = fill ? Math.max(box.w / src.w, box.h / src.h) : Math.min(box.w / src.w, box.h / src.h);
  return { k, x: (box.w - src.w * k) / 2, y: fill ? (box.h - src.h * k) / 2 : box.h - src.h * k };
}

export function closeView(box: Size, src: Size, fill: boolean, pts: Pt[], zoom: Zoom, side: Side): View {
  const whole = wholeView(box, src, fill);
  // 거울 화면(fill)은 통째로 뒤집혀 보이므로 그림의 반대쪽 눈을 고릅니다
  const first = (side === 'left') !== fill;
  const [outer, inner, lid, wing] = first ? [33, 133, 159, 64] : [263, 362, 386, 294];
  const [x, y] = zoom === 'lips' ? pts[13] : zoom === 'eye' ? spot(pts, [outer, inner, 0.42]) : spot(pts, [lid, wing, 0.04]);
  const span = faceSize(pts) * (zoom === 'eye' ? 0.46 : 0.6);
  const k = Math.min(whole.k * 6, Math.max(whole.k, Math.min(box.w, box.h) / span));
  const at = { k, x: box.w / 2 - x * k, y: box.h / 2 - y * k };
  if (!fill) return at;
  // 얼굴이 화면 끝에 있어도 영상 바깥의 빈 곳은 보이지 않게 합니다
  return { k, x: Math.min(0, Math.max(box.w - src.w * k, at.x)), y: Math.min(0, Math.max(box.h - src.h * k, at.y)) };
}

/** 크게 볼 때 얼굴의 작은 움직임까지 쫓으면 화면이 출렁입니다. 조금 움직이면 그대로 두고, 많이 벗어난 만큼만 따라갑니다 */
export function follow(box: Size, src: Size, fill: boolean, old: View | null, to: View): View {
  if (!old) return to;
  const k = Math.abs(to.k / old.k - 1) > 0.15 ? to.k : old.k;
  const room = Math.min(box.w, box.h) * 0.08;
  const one = (len: number, all: number, was: number, next: number) => {
    // 화면 한가운데에 오는 그림의 자리끼리 견줍니다
    const [a, b] = [(len / 2 - was) / old.k, (len / 2 - next) / to.k];
    const off = (b - a) * k;
    const at = len / 2 - (a + (off - Math.max(-room, Math.min(room, off))) / k) * k;
    return fill ? Math.min(0, Math.max(len - all * k, at)) : at;
  };
  return { k, x: one(box.w, src.w, old.x, to.x), y: one(box.h, src.h, old.y, to.y) };
}

/** 얼굴 한가운데가 화면 한가운데에 있는지. 경계에서 깜빡이지 않게, 맞은 뒤에는 조금 더 벗어나야 어긋난 것으로 봅니다 */
export function centered(box: Size, { k, x, y }: View, pts: Pt[], was: boolean): boolean {
  const mid = (i: 0 | 1, a: number, b: number) => (pts[a][i] + pts[b][i]) / 2;
  const off = Math.hypot(mid(0, 234, 454) * k + x - box.w / 2, mid(1, 10, 152) * k + y - box.h / 2);
  return off < faceSize(pts) * k * (was ? 0.2 : 0.14);
}

/** ms가 지난 만큼 to 쪽으로 부드럽게 옮깁니다 */
export function glide(from: View | null, to: View, ms: number): View {
  if (!from) return to;
  const t = 1 - Math.exp(-ms / 160);
  return { k: from.k + (to.k - from.k) * t, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

/** 가만히 있을 때의 떨림은 눌러 주고, 얼굴이 움직이면 그만큼 바로 따라갑니다 */
export function steady(old: Pt[] | null, now: Pt[]): Pt[] {
  if (!old) return now;
  const w = faceSize(now) || 1;
  const gone = (i: number) => Math.hypot(now[i][0] - old[i][0], now[i][1] - old[i][1]) / w;
  // 눈을 깜빡이는 것과 상관없는 점들로 얼굴 전체의 움직임을 봅니다
  const face = [10, 152, 234, 454, 168].reduce((s, i) => s + gone(i), 0) / 5;
  return now.map((p, i) => {
    const t = Math.min(1, 0.3 + Math.max(face, gone(i)) * 45);
    return [old[i][0] + (p[0] - old[i][0]) * t, old[i][1] + (p[1] - old[i][1]) * t];
  });
}
