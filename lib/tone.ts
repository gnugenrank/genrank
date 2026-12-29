/**
 * 사진에서 피부와 입술 색을 재고, 제품 색을 올렸을 때의 색을 어림합니다.
 *
 * 조명이 사람마다 달라서 다음 순서로 다룹니다.
 *  1. 번들거림과 그림자를 버리고 가운데 값만 씁니다 (robustMean).
 *  2. 조명 색을 뺍니다. 흰 종이는 없어도 됩니다.
 *     - 흰 종이를 눌렀으면 그 종이를 기준으로 조명의 색과 밝기를 모두 뺍니다 (whiteBalance).
 *     - 없으면 사진에서 얼굴 밖의 가장 밝은 곳을 조명 색으로 어림해 색만 뺍니다 (estimateWhite, balanceChroma).
 *     - 어림할 만한 밝은 곳도 없으면 보정하지 않고 그렇게 알립니다.
 *  3. 너무 어둡거나, 하얗게 날아갔거나, 좌우 밝기가 다르면 알립니다 (checkQuality).
 *  4. 결과는 숫자 하나가 아니라 단계와 범위로 말합니다 (toneOf).
 *
 * 두 제품끼리의 색 비교는 조명과 무관합니다. 조명에 흔들리는 것은 '내 피부와 입술 색'뿐입니다.
 * 이 파일의 계산은 화면 없이 테스트합니다 (tests/tone.test.ts). 기준값은 모두 이 서비스가 정한 참고값입니다.
 */
import { compareHex, deltaE, parseShadeName, rgbToLab, type Lab, type ShadeCompare, shadeLevel } from './shade';
import type { Category } from './types';

/** sRGB 0~255 */
export type Rgb = [number, number, number];
/** 빛의 양에 비례하는 값 0~1 */
export type Lin = [number, number, number];

export const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const toSrgb = (l: number) => {
  const c = Math.min(1, Math.max(0, l));
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
};
export const rgbToLin = (c: Rgb): Lin => [toLinear(c[0]), toLinear(c[1]), toLinear(c[2])];
export const linToRgb = (l: Lin): Rgb => [toSrgb(l[0]), toSrgb(l[1]), toSrgb(l[2])];
export const luminance = (l: Lin) => 0.2126729 * l[0] + 0.7151522 * l[1] + 0.072175 * l[2];
export const linToLab = (l: Lin): Lab => rgbToLab(linToRgb(l));
export const rgbToHex = (c: Rgb) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

/** 밝은 쪽과 어두운 쪽을 trim 비율만큼 버리고 평균합니다. 번들거림과 그림자가 빠집니다. */
export function robustMean(pixels: Rgb[], trim = 0.1): Lin | null {
  if (!pixels.length) return null;
  const lin = pixels.map(rgbToLin).sort((a, b) => luminance(a) - luminance(b));
  const cut = Math.min(Math.floor(lin.length * trim), Math.floor((lin.length - 1) / 2));
  const kept = lin.slice(cut, lin.length - cut);
  const sum = kept.reduce<Lin>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]);
  return [sum[0] / kept.length, sum[1] / kept.length, sum[2] / kept.length];
}

/** 흰 종이가 빛을 되돌리는 비율. 복사용지 기준 참고값 */
export const PAPER = 0.9;

/**
 * 흰 종이로 조명의 색과 밝기를 뺍니다. 종이가 (PAPER, PAPER, PAPER)가 되도록 채널마다 나눕니다.
 * 종이가 너무 어둡게 찍혔거나 하얗게 날아갔으면 기준으로 쓸 수 없어 null입니다.
 */
export function whiteBalance(color: Lin, white: Lin): Lin | null {
  if (!isUsableWhite(white)) return null;
  return [0, 1, 2].map((i) => Math.min(1, (color[i] / white[i]) * PAPER)) as Lin;
}
export const isUsableWhite = (white: Lin) => Math.min(...white) > 0.05 && Math.max(...white) < 0.98;

/** 색만 맞춥니다. 밝기는 그대로 둡니다. 흰 종이 없이 어림한 조명 색에 씁니다. */
export function balanceChroma(color: Lin, white: Lin): Lin {
  const y = luminance(white);
  return [0, 1, 2].map((i) => Math.min(1, (color[i] * y) / white[i])) as Lin;
}

/** 조명 보정의 기준. paper는 사용자가 누른 흰 종이, auto는 사진에서 어림한 조명 색입니다. */
/** from: 자동 어림의 근거. bright는 얼굴 밖의 밝은 곳, eyes는 눈 흰자 */
export type Light = { kind: 'paper' | 'auto'; white: Lin; from?: 'bright' | 'eyes' } | null;
export const correct = (c: Lin, light: Light): Lin =>
  !light ? c : light.kind === 'paper' ? (whiteBalance(c, light.white) ?? c) : balanceChroma(c, light.white);

/** 피부 밝기를 나타내는 각도(ITA). 클수록 밝습니다. */
export const ita = ([L, , b]: Lab) => (Math.atan2(L - 50, b) * 180) / Math.PI;
/** 색상각. 피부에서는 클수록 노란 기, 작을수록 붉은 기가 돕니다. */
export const hueAngle = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;

export type Depth = 'fair' | 'light' | 'medium' | 'tan' | 'deep';
export type Undertone = 'warm' | 'neutral' | 'cool';

/** 밝기 단계의 경계(ITA)와, 그 단계에서 흔히 고르는 호수 범위. 브랜드마다 호수가 달라 참고값입니다. */
export const DEPTHS: { id: Depth; above: number; label: string; ho: string }[] = [
  { id: 'fair', above: 55, label: '아주 밝은 편', ho: '13~17호' },
  { id: 'light', above: 41, label: '밝은 편', ho: '17~21호' },
  { id: 'medium', above: 28, label: '중간', ho: '21~23호' },
  { id: 'tan', above: 10, label: '차분한 편', ho: '23~25호' },
  { id: 'deep', above: -Infinity, label: '깊은 편', ho: '25호 이상' },
];
export const UNDERTONE_LABEL: Record<Undertone, string> = { warm: '웜(노란 기)', neutral: '뉴트럴', cool: '쿨(붉은 기)' };
const WARM_ABOVE = 62;
const COOL_BELOW = 52;

export type Tone = {
  depth: Depth; depthLabel: string; ho: string; undertone: Undertone; undertoneLabel: string; ita: number; hue: number;
  /** 밝기를 호수 눈금 위의 한 점으로 어림한 값 (13~27). 범위가 아니라 가운데 값입니다. */
  hoValue: number;
};

/** 밝기 각도(ITA)와 호수를 잇는 점. DEPTHS의 경계와 같은 자리이고, 사이는 곧게 잇습니다. 참고값입니다. */
const HO_POINTS: [number, number][] = [[62, 13], [55, 17], [41, 21], [28, 23], [10, 25], [-5, 27]];
export function hoOfIta(i: number): number {
  if (i >= HO_POINTS[0][0]) return HO_POINTS[0][1];
  for (let k = 1; k < HO_POINTS.length; k++) {
    const [[i0, h0], [i1, h1]] = [HO_POINTS[k - 1], HO_POINTS[k]];
    if (i >= i1) return Math.round((h0 + ((i0 - i) / (i0 - i1)) * (h1 - h0)) * 10) / 10;
  }
  return HO_POINTS[HO_POINTS.length - 1][1];
}
/** 흔히 쓰는 호수 눈금 */
export const HO_STEPS = [13, 15, 17, 19, 21, 23, 25, 27];
export const nearestHo = (v: number) => HO_STEPS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

/** 평소 쓰는 호수가 내 피부에 어떤지. bright면 그 호수가 내 피부보다 밝다는 뜻입니다. */
export type Feel = 'fit' | 'bright' | 'dark';
export const FEEL_LABEL: Record<Feel, string> = { fit: '잘 맞아요', bright: '조금 밝아요', dark: '조금 어두워요' };
export type Anchor = {
  ho?: number;
  undertone?: Undertone;
  feel?: Feel;
  /** 지금 쓰는 제품에서 골랐으면 그 제품 id와 보여 줄 이름 */
  productId?: string;
  label?: string;
};
const clampHo = (v: number) => Math.min(HO_STEPS[HO_STEPS.length - 1], Math.max(HO_STEPS[0], v));

/** 지금 쓰는 제품의 호수 이름에서 기준을 읽습니다. 예: '21N1' → 21호, 뉴트럴. 호수를 읽을 수 없으면 null */
export function anchorFromShade(shadeName: string): Pick<Anchor, 'ho' | 'undertone'> | null {
  const t = parseShadeName(shadeName, 'base');
  return t?.ho ? { ho: t.ho, undertone: t.undertone } : null;
}
export type SkinShade = {
  /** 호수 눈금 위의 내 자리 */
  ho: number;
  undertone: Undertone;
  /** 화면에 쓰는 말 */
  text: string;
  /** anchor: 평소 쓰는 호수. paper: 흰 종이로 잰 값. rough: 흰 종이 없이 어림한 값 */
  basis: 'anchor' | 'paper' | 'rough';
  /** 평소 쓰는 호수와 사진으로 잰 값이 두 호수 넘게 다를 때의 안내 */
  note?: string;
};

/**
 * 내 피부를 호수 눈금 위에 놓습니다. 믿을 만한 순서대로 씁니다.
 *  1. 평소 쓰는 호수를 알려 줬으면 그것이 기준입니다. 사진은 톤을 보고, 크게 다르면 알리는 데만 씁니다.
 *  2. 흰 종이로 쟀으면 밝기까지 맞췄으므로 호수 하나로 말합니다.
 *  3. 흰 종이 없이 잰 밝기는 카메라가 밝기를 바꾸므로 앞뒤 한 호수씩의 범위로 말합니다.
 */
export function skinShade(tone: Tone, paper: boolean, anchor: Anchor = {}): SkinShade {
  const measured = nearestHo(tone.hoValue);
  const undertone = anchor.undertone ?? tone.undertone;
  if (anchor.ho) {
    // 평소 호수가 밝게 느껴지면 한 호수 어두운 쪽을, 어둡게 느껴지면 한 호수 밝은 쪽을 내 자리로 봅니다
    const feel = anchor.feel ?? 'fit';
    const ho = clampHo(anchor.ho + (feel === 'bright' ? 2 : feel === 'dark' ? -2 : 0));
    const far = paper && Math.abs(measured - ho) >= 4;
    return {
      ho, undertone, basis: 'anchor',
      text: feel === 'fit' ? `평소 쓰는 ${anchor.ho}호 기준` : `평소 쓰는 ${anchor.ho}호가 ${feel === 'bright' ? '밝아서' : '어두워서'} ${ho}호 쪽`,
      note: far ? `사진으로는 ${measured}호 안팎으로 나왔어요. 고른 호수가 ${measured < ho ? '어둡게' : '밝게'} 느껴진다면 한 호수 옮겨 보세요.` : undefined,
    };
  }
  if (paper) return { ho: tone.hoValue, undertone, basis: 'paper', text: `${measured}호 안팎` };
  const [lo, hi] = [Math.max(HO_STEPS[0], measured - 2), Math.min(HO_STEPS[HO_STEPS.length - 1], measured + 2)];
  return { ho: tone.hoValue, undertone, basis: 'rough', text: `${lo}~${hi}호 (어림값)` };
}

export function toneOf(skin: Lab): Tone {
  const i = ita(skin);
  const h = hueAngle(skin);
  const d = DEPTHS.find((x) => i > x.above)!;
  const undertone: Undertone = h >= WARM_ABOVE ? 'warm' : h <= COOL_BELOW ? 'cool' : 'neutral';
  return { depth: d.id, depthLabel: d.label, ho: d.ho, undertone, undertoneLabel: UNDERTONE_LABEL[undertone], ita: Math.round(i), hue: Math.round(h), hoValue: hoOfIta(i) };
}

export type Issue = 'dark' | 'bright' | 'uneven' | 'cast' | 'no-white' | 'no-face';
export type Confidence = 'high' | 'mid' | 'low';

export const ISSUE_TEXT: Record<Issue, string> = {
  dark: '너무 어두워요. 밝은 곳에서 다시 찍어 주세요.',
  bright: '빛이 너무 세서 하얗게 날아간 곳이 있어요. 빛을 등지지 말고 조금 물러나 주세요.',
  uneven: '얼굴 한쪽만 밝아요. 빛을 정면에서 받도록 돌아서 주세요.',
  cast: '조명 색이 한쪽으로 치우쳐 보여요. 흰 종이로 보정하거나 창가에서 찍어 주세요.',
  'no-white': '조명 색을 어림할 만한 밝은 곳이 사진에 없고 눈 흰자도 밝게 찍히지 않아 보정하지 못했어요. 흰 벽 앞에서 찍거나, 흰 종이가 있으면 눌러 주세요.',
  'no-face': '얼굴 위치를 대략 잡았어요. 동그라미가 볼과 이마에, 색이 입술에 놓이지 않았으면 ‘위치 맞추기’로 끌어서 옮겨 주세요.',
};
export const CONFIDENCE_LABEL: Record<Confidence, string> = { high: '높음', mid: '보통', low: '낮음' };

export type QualityInput = {
  /** 보정하기 전의 피부색 */
  skin: Lin;
  /** 왼쪽 볼과 오른쪽 볼 (보정 전) */
  left?: Lin;
  right?: Lin;
  /** 피부 영역에서 하얗게 날아간 화소의 비율 0~1 */
  clipped: number;
  /** 조명 색을 뺀 뒤의 피부색. 자동으로 어림했을 때 조명 색이 남았는지 봅니다. */
  corrected?: Lin;
  /** 조명 보정: 흰 종이, 자동 어림, 못함 */
  white: 'paper' | 'auto' | 'none';
  /** 얼굴 위치를 자동으로 찾았는지 */
  face: boolean;
};

/**
 * 사진이 재기에 알맞은지 봅니다. 다시 찍어야 풀리는 문제(dark, bright, uneven, cast)가 있으면 신뢰도는 '낮음',
 * 그런 문제가 없고 흰 종이 보정과 얼굴 찾기를 모두 했으면 '높음', 그 밖에는 '보통'입니다.
 * 흰 종이가 없어도 잴 수 있고, 그때는 '보통'까지입니다.
 */
export function checkQuality(q: QualityInput): { issues: Issue[]; confidence: Confidence } {
  const issues: Issue[] = [];
  const y = luminance(q.skin);
  if (y < 0.06) issues.push('dark');
  if (q.clipped > 0.05 || y > 0.85) issues.push('bright');
  if (q.left && q.right) {
    const [a, b] = [luminance(q.left), luminance(q.right)];
    if (Math.max(a, b) / Math.max(1e-6, Math.min(a, b)) > 1.4) issues.push('uneven');
  }
  // 피부색은 조명이 고르면 색상각 25~85도 안에 듭니다. 벗어나면 조명 색이 섞인 것으로 봅니다.
  if (q.white !== 'paper') {
    const h = hueAngle(linToLab(q.corrected ?? q.skin));
    if (h < 25 || h > 85) issues.push('cast');
  }
  const retake = issues.length > 0;
  if (q.white === 'none') issues.push('no-white');
  if (!q.face) issues.push('no-face');
  return { issues, confidence: retake ? 'low' : q.white === 'paper' && q.face ? 'high' : 'mid' };
}

/** 제품의 종류. 얼마나 비치는지가 다릅니다. */
export type Kind = 'tint' | 'lipstick' | 'balm' | 'cushion' | 'foundation' | 'concealer';
/** 피부나 입술 색이 얼마나 가려지는지 0~1. 발라 보고 잰 값이 아니라 이 서비스가 정한 참고값입니다. */
export const OPACITY: Record<Kind, number> = { tint: 0.55, lipstick: 0.85, balm: 0.25, cushion: 0.5, foundation: 0.6, concealer: 0.8 };
export const KIND_LABEL: Record<Kind, string> = { tint: '틴트', lipstick: '립스틱', balm: '컬러 립밤', cushion: '쿠션', foundation: '파운데이션', concealer: '컨실러' };
export const LIP_KINDS: Kind[] = ['tint', 'lipstick', 'balm'];
export const BASE_KINDS: Kind[] = ['cushion', 'foundation', 'concealer'];

/** 바탕색 위에 제품 색을 올린 색. 빛의 양으로 섞습니다. */
export function applyColor(base: Lin, product: Lin, opacity: number): Lin {
  const o = Math.min(1, Math.max(0, opacity));
  return [0, 1, 2].map((i) => base[i] * (1 - o) + product[i] * o) as Lin;
}

/**
 * 같은 바탕(내 입술이나 피부) 위에 두 제품을 올렸을 때의 색 차이.
 * 많이 비치는 제품끼리는 바탕색이 섞여 견본보다 더 비슷해집니다.
 */
export function compareApplied(base: Lin, a: { color: Lin; kind: Kind }, b: { color: Lin; kind: Kind }): ShadeCompare {
  const d = Math.round(deltaE(linToLab(applyColor(base, a.color, OPACITY[a.kind])), linToLab(applyColor(base, b.color, OPACITY[b.kind]))) * 10) / 10;
  return { deltaE: d, level: shadeLevel(d) };
}

/** 베이스 제품 색이 내 피부색과 얼마나 가까운지. 작을수록 가깝습니다. */
export const skinDistance = (skin: Lin, product: Lin) => Math.round(deltaE(linToLab(skin), linToLab(product)) * 10) / 10;

export const hexToLin = (hex: string): Lin | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  return m ? rgbToLin([0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as Rgb) : null;
};
export { compareHex };

/* ---------- 사진에서 잴 자리 ---------- */

export type Circle = { x: number; y: number; r: number };
export type Regions = {
  /** 피부: 왼쪽 볼, 오른쪽 볼, 이마 */
  left: Circle;
  right: Circle;
  forehead: Circle;
  /** 입술 위아래 */
  lips: Circle[];
  /** 입술 바깥 윤곽 (화소 좌표) */
  lipPath: [number, number][];
  /** 입술을 좌우로 나누는 세로선의 x */
  midX: number;
  /** 눈 흰자 자리. 얼굴 메시로 찾았을 때만 있습니다. 조명 색을 어림할 밝은 곳이 없을 때 씁니다. */
  eyes?: Circle[];
};

/** MediaPipe 얼굴 메시(478점)에서 쓰는 점 번호 */
export const LIPS_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const P = { leftCheek: 50, rightCheek: 280, forehead: 151, faceLeft: 234, faceRight: 454, lipTop: 0, lipInTop: 13, lipInBottom: 14, lipBottom: 17 };

/** 얼굴 메시의 점(0~1)으로 잴 자리를 정합니다. 점이 모자라면 null */
export function landmarkRegions(points: { x: number; y: number }[], w: number, h: number): Regions | null {
  if (points.length < 468) return null;
  const at = (i: number): [number, number] => [points[i].x * w, points[i].y * h];
  const mid = (a: number, b: number): [number, number] => [(at(a)[0] + at(b)[0]) / 2, (at(a)[1] + at(b)[1]) / 2];
  const faceW = Math.abs(at(P.faceRight)[0] - at(P.faceLeft)[0]);
  if (!(faceW > 20)) return null;
  const c = ([x, y]: [number, number], k: number): Circle => ({ x, y, r: Math.max(2, faceW * k) });
  const [a, b] = [c(at(P.leftCheek), 0.05), c(at(P.rightCheek), 0.05)];
  return {
    left: a.x <= b.x ? a : b,
    right: a.x <= b.x ? b : a,
    forehead: c(at(P.forehead), 0.05),
    lips: [c(mid(P.lipTop, P.lipInTop), 0.018), c(mid(P.lipBottom, P.lipInBottom), 0.025)],
    lipPath: LIPS_OUTER.map(at),
    midX: (at(P.lipTop)[0] + at(P.lipBottom)[0]) / 2,
    eyes: scleraSpots(points, w, h),
  };
}

/** 눈동자 점(468~477)이 있을 때, 눈동자 가장자리와 눈 양 끝 사이의 흰자 자리 네 곳. 눈이 작게 찍혀 틈이 2화소도 안 되면 뺍니다. */
export function scleraSpots(points: { x: number; y: number }[], w: number, h: number): Circle[] {
  if (points.length < 478) return [];
  const at = (i: number): [number, number] => [points[i].x * w, points[i].y * h];
  const out: Circle[] = [];
  // [눈동자 가운데, 눈동자 가장자리, 눈 바깥 끝, 눈 안쪽 끝]
  for (const [center, edge, c1, c2] of [[468, 469, 33, 133], [473, 474, 263, 362]]) {
    const o = at(center);
    const iris = Math.hypot(at(edge)[0] - o[0], at(edge)[1] - o[1]);
    for (const corner of [c1, c2]) {
      const q = at(corner);
      const dist = Math.hypot(q[0] - o[0], q[1] - o[1]);
      const gap = dist - iris;
      if (!(gap >= 2)) continue;
      const t = (iris + gap * 0.45) / dist;
      out.push({ x: o[0] + (q[0] - o[0]) * t, y: o[1] + (q[1] - o[1]) * t, r: Math.max(1.2, gap * 0.3) });
    }
  }
  return out;
}

/** 얼굴을 찾지 못했을 때 쓰는 안내선. 화면 가운데의 타원에 얼굴을 맞추게 합니다. */
export function guideOval(w: number, h: number) {
  const rx = Math.min(w, h) * 0.27;
  return { cx: w / 2, cy: h * 0.47, rx, ry: Math.min(rx * 1.35, h * 0.42) };
}
export type Oval = { cx: number; cy: number; rx: number; ry: number };
/** 얼굴 타원 안에서 잴 자리를 정합니다 */
export function ovalRegions({ cx, cy, rx, ry }: Oval): Regions {
  const [lx, ly, lrx, lry] = [cx, cy + ry * 0.5, rx * 0.36, ry * 0.1];
  return {
    left: { x: cx - rx * 0.5, y: cy + ry * 0.12, r: rx * 0.12 },
    right: { x: cx + rx * 0.5, y: cy + ry * 0.12, r: rx * 0.12 },
    forehead: { x: cx, y: cy - ry * 0.6, r: rx * 0.12 },
    ...lipsAt(lx, ly, lrx, lry),
  };
}
/** 타원 모양 입술. 얼굴 메시가 없을 때 씁니다. */
function lipsAt(x: number, y: number, rx: number, ry: number): Pick<Regions, 'lips' | 'lipPath' | 'midX'> {
  const lipPath = Array.from({ length: 24 }, (_, i): [number, number] => {
    const t = (i / 24) * Math.PI * 2;
    return [x + Math.cos(t) * rx, y + Math.sin(t) * ry];
  });
  return { lips: [{ x, y: y + ry * 0.4, r: ry * 0.45 }], lipPath, midX: x };
}
export const guideRegions = (w: number, h: number): Regions => ovalRegions(guideOval(w, h));

/** 피부색으로 보이는 화소인지. 밝은 곳에서 찍은 사진 기준의 널리 쓰이는 규칙입니다. */
const skinLike = (r: number, g: number, b: number) => r > 95 && g > 40 && b > 20 && r > g && r > b && r - g > 12 && Math.max(r, g, b) - Math.min(r, g, b) > 15;

/**
 * 얼굴 메시 없이 얼굴 자리를 대략 잡습니다. 피부색으로 보이는 화소가 가장 많이 모인 세로줄 구간을 얼굴 폭으로 보고,
 * 높이는 폭에서 어림합니다(목까지 이어진 피부는 빼려고). 피부색이 너무 적거나 사진 대부분이면 null입니다.
 * 어림이므로 화면에서 사용자가 표시를 끌어 고칠 수 있게 합니다.
 */
export function findSkinOval(data: ArrayLike<number>, w: number, h: number): Oval | null {
  // 전구색 조명 아래에서는 흰 벽과 흰 옷도 피부색처럼 보입니다. 사진에서 가장 밝은 곳을 흰색으로 보고 색을 맞춘 뒤 먼저 찾고,
  // 그렇게 해서 못 찾으면(밝은 곳이 피부뿐인 사진) 색을 맞추지 않고 다시 찾습니다.
  return skinOval(data, w, h, brightGains(data, w, h)) ?? skinOval(data, w, h, [1, 1, 1]);
}

/** 가장 밝은 5%(하얗게 날아간 곳은 빼고)가 무채색이 되게 하는 채널별 배율. 색이 너무 치우쳐 있으면 쓰지 않습니다. */
function brightGains(data: ArrayLike<number>, w: number, h: number): [number, number, number] {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 8000)));
  const px: [number, number, number][] = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (Math.max(data[i], data[i + 1], data[i + 2]) < 250) px.push([data[i], data[i + 1], data[i + 2]]);
    }
  if (px.length < 50) return [1, 1, 1];
  px.sort((a, b) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2]));
  const top = px.slice(0, Math.max(10, Math.floor(px.length * 0.05)));
  const m = [0, 1, 2].map((c) => top.reduce((s, p) => s + p[c], 0) / top.length);
  const [lo, hi] = [Math.min(...m), Math.max(...m)];
  if (lo < 30 || hi / lo > 2.2) return [1, 1, 1];
  const avg = (m[0] + m[1] + m[2]) / 3;
  return [avg / m[0], avg / m[1], avg / m[2]];
}

function skinOval(data: ArrayLike<number>, w: number, h: number, gain: [number, number, number]): Oval | null {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 30000)));
  const [cols, rows] = [new Array<number>(Math.ceil(w / step)).fill(0), new Array<number>(Math.ceil(h / step)).fill(0)];
  let total = 0;
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (!skinLike(data[i] * gain[0], data[i + 1] * gain[1], data[i + 2] * gain[2])) continue;
      cols[x / step | 0]++;
      rows[y / step | 0]++;
      total++;
    }
  const share = total / (cols.length * rows.length);
  if (share < 0.03 || share > 0.7) return null;
  // 가장 많은 줄의 30% 이상인 줄이 이어진 구간 가운데, 가장 많은 줄을 품은 것
  const span = (v: number[]) => {
    const peak = v.indexOf(Math.max(...v));
    const cut = v[peak] * 0.3;
    let [a, b] = [peak, peak];
    while (a > 0 && v[a - 1] >= cut) a--;
    while (b < v.length - 1 && v[b + 1] >= cut) b++;
    return [a * step, (b + 1) * step] as const;
  };
  const [x0, x1] = span(cols);
  const [y0] = span(rows);
  const rx = (x1 - x0) / 2;
  if (rx < Math.min(w, h) * 0.08) return null;
  const ry = Math.min(rx * 1.35, (h - y0) / 2);
  return { cx: (x0 + x1) / 2, cy: y0 + ry, rx, ry };
}

/**
 * 얼굴 타원 아래쪽에서 입술을 찾습니다. 볼보다 붉은 기가 뚜렷한 화소가 모인 곳입니다.
 * 찾으면 그 자리에 맞춘 Regions를, 못 찾으면 받은 것을 그대로 돌려줍니다.
 */
export function withFoundLips(data: ArrayLike<number>, w: number, h: number, oval: Oval, regions: Regions): Regions {
  const red = (i: number) => (data[i] - data[i + 1]) / Math.max(1, data[i] + data[i + 1] + data[i + 2]);
  const cheek = [...pixelsIn(data, w, h, regions.left), ...pixelsIn(data, w, h, regions.right)].map(([r, g, b]) => (r - g) / Math.max(1, r + g + b)).sort((a, b) => a - b);
  if (!cheek.length) return regions;
  const floor = cheek[cheek.length >> 1] + 0.035;
  const [x0, x1, y0, y1] = [oval.cx - oval.rx * 0.55, oval.cx + oval.rx * 0.55, oval.cy + oval.ry * 0.25, oval.cy + oval.ry * 0.85].map(Math.round);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
      const i = (y * w + x) * 4;
      if (data[i] > 50 && red(i) > floor) {
        xs.push(x);
        ys.push(y);
      }
    }
  const area = Math.max(1, (x1 - x0) * (y1 - y0));
  if (xs.length < area * 0.02 || xs.length > area * 0.6) return regions;
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  const q = (v: number[], t: number) => v[Math.min(v.length - 1, Math.floor(v.length * t))];
  const [lx0, lx1, ly0, ly1] = [q(xs, 0.04), q(xs, 0.96), q(ys, 0.06), q(ys, 0.94)];
  const [rx, ry] = [(lx1 - lx0) / 2, (ly1 - ly0) / 2];
  if (rx < oval.rx * 0.12 || ry < 2 || ry > rx) return regions;
  return { ...regions, ...lipsAt((lx0 + lx1) / 2, (ly0 + ly1) / 2, rx, ry) };
}

/* ---------- 잴 자리를 사용자가 고치기 ---------- */

export type Spot = 'left' | 'right' | 'forehead' | 'lips';
export const SPOT_LABEL: Record<Spot, string> = { left: '왼쪽 볼', right: '오른쪽 볼', forehead: '이마', lips: '입술' };
const lipCenter = (r: Regions) => {
  const ys = r.lipPath.map((p) => p[1]);
  return { x: r.midX, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
};
export const spotAt = (r: Regions, s: Spot) => (s === 'lips' ? lipCenter(r) : { x: r[s].x, y: r[s].y });

/** 누른 자리에서 가장 가까운 표시. slack(화소) 안에 없으면 null */
export function hitSpot(r: Regions, x: number, y: number, slack: number): Spot | null {
  const best = (['left', 'right', 'forehead', 'lips'] as const)
    .map((s) => ({ s, d: Math.hypot(spotAt(r, s).x - x, spotAt(r, s).y - y) }))
    .sort((a, b) => a.d - b.d)[0];
  return best.d <= slack ? best.s : null;
}
/** 표시 하나를 (x, y)로 옮깁니다. 사진 밖으로는 나가지 않습니다. */
export function moveSpot(r: Regions, s: Spot, x: number, y: number, w: number, h: number): Regions {
  const [nx, ny] = [Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))];
  if (s !== 'lips') return { ...r, [s]: { ...r[s], x: nx, y: ny } };
  const c = lipCenter(r);
  const [dx, dy] = [nx - c.x, ny - c.y];
  return { ...r, midX: r.midX + dx, lipPath: r.lipPath.map(([px, py]) => [px + dx, py + dy]), lips: r.lips.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })) };
}
/** 입술 크기를 k배로. 가운데는 그대로입니다. */
export function scaleLips(r: Regions, k: number): Regions {
  const c = lipCenter(r);
  const f = (v: number, o: number) => o + (v - o) * k;
  return { ...r, lipPath: r.lipPath.map(([px, py]) => [f(px, c.x), f(py, c.y)]), lips: r.lips.map((l) => ({ x: f(l.x, c.x), y: f(l.y, c.y), r: l.r * k })) };
}

/** RGBA 화소 배열에서 원 안의 화소를 모읍니다. 사진 밖은 건너뜁니다. */
export function pixelsIn(data: ArrayLike<number>, w: number, h: number, { x, y, r }: Circle): Rgb[] {
  const out: Rgb[] = [];
  const [x0, x1, y0, y1] = [Math.max(0, Math.floor(x - r)), Math.min(w - 1, Math.ceil(x + r)), Math.max(0, Math.floor(y - r)), Math.min(h - 1, Math.ceil(y + r))];
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      if ((px - x) ** 2 + (py - y) ** 2 > r * r) continue;
      const i = (py * w + px) * 4;
      out.push([data[i], data[i + 1], data[i + 2]]);
    }
  return out;
}
/** 하얗게 날아간 화소의 비율 */
export const clippedRatio = (pixels: Rgb[]) => (pixels.length ? pixels.filter((p) => Math.max(...p) >= 250).length / pixels.length : 0);

export type Measure = { skin: Lin; lip: Lin; rawSkin: Lin; left: Lin; right: Lin; clipped: number; light: Light };

/**
 * 흰 종이가 없을 때 조명 색을 어림합니다. 얼굴 밖에서 피부보다 뚜렷하게 밝은 곳(하얗게 날아간 곳은 빼고)의 평균입니다.
 * 흰 벽, 흰 옷, 천장 조명 둘레처럼 피부보다 밝은 곳이 있어야 하고, 색이 너무 치우쳐 있으면 흰 물체가 아닐 수 있어 쓰지 않습니다.
 */
export function estimateWhite(data: ArrayLike<number>, w: number, h: number, regions: Regions, skin: Lin): Lin | null {
  const xs = [regions.left.x, regions.right.x];
  const pad = Math.abs(xs[1] - xs[0]) * 0.75;
  const ys = [regions.forehead.y, ...regions.lipPath.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 20000)));
  const found: Lin[] = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
      const i = (y * w + x) * 4;
      if (Math.max(data[i], data[i + 1], data[i + 2]) >= 250) continue;
      found.push(rgbToLin([data[i], data[i + 1], data[i + 2]]));
    }
  // 피부보다 뚜렷하게 밝은 곳만 씁니다. 그런 곳이 사진의 0.3%도 안 되면 어림하지 않습니다.
  const floor = luminance(skin) * 1.25;
  const top = found.filter((p) => luminance(p) > floor);
  if (top.length < Math.max(20, found.length * 0.003)) return null;
  const mean = top.reduce<Lin>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / top.length) as Lin;
  if (Math.min(...mean) < 0.05 || Math.max(...mean) / Math.min(...mean) > 2.2) return null; // 흰 물체로 보기 어려움
  return mean;
}

/**
 * 눈 흰자는 완전한 흰색이 아니라 살짝 붉고 노란 기가 돕니다. 그만큼을 빼고 조명 색으로 봅니다.
 * 사람마다 다르고 잰 값이 아니라 이 서비스가 정한 참고값입니다.
 */
export const SCLERA_TINT: Lin = [1.1, 1, 0.92];
/**
 * 얼굴 밖에 밝은 곳이 없을 때 눈 흰자로 조명 색을 어림합니다. 흰자가 피부보다 뚜렷하게 밝게 찍혔을 때만 씁니다.
 * 눈을 가늘게 떴거나 그림자가 지면 눈꺼풀이나 속눈썹이 잡히므로, 피부보다 밝지 않으면 쓰지 않습니다.
 */
export function scleraWhite(data: ArrayLike<number>, w: number, h: number, eyes: Circle[] | undefined, skin: Lin): Lin | null {
  if (!eyes?.length) return null;
  const px = eyes.flatMap((c) => pixelsIn(data, w, h, c)).filter((p) => Math.max(...p) < 250).map(rgbToLin);
  if (px.length < 24) return null;
  // 핏줄과 속눈썹을 피해 밝은 쪽 절반만 씁니다
  const top = px.sort((a, b) => luminance(b) - luminance(a)).slice(0, Math.ceil(px.length / 2));
  const mean = top.reduce<Lin>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v, i) => v / top.length / SCLERA_TINT[i]) as Lin;
  if (luminance(mean) < luminance(skin) * 1.15) return null;
  if (Math.min(...mean) < 0.05 || Math.max(...mean) / Math.min(...mean) > 2.2) return null;
  return mean;
}

/**
 * 사진에서 피부와 입술 색을 잽니다. 흰 종이(paper)를 주면 그것으로, 없으면 조명 색을 어림해(auto) 보정합니다.
 * 잴 화소가 없으면 null
 */
export function measure(data: ArrayLike<number>, w: number, h: number, regions: Regions, paper: Lin | null): Measure | null {
  const px = (c: Circle) => pixelsIn(data, w, h, c);
  const [l, r, f] = [px(regions.left), px(regions.right), px(regions.forehead)];
  const skinPx = [...l, ...r, ...f];
  const [rawSkin, left, right, rawLip] = [robustMean(skinPx), robustMean(l), robustMean(r), robustMean(regions.lips.flatMap(px), 0.15)];
  if (!rawSkin || !left || !right || !rawLip) return null;
  const bright = paper ? null : estimateWhite(data, w, h, regions, rawSkin);
  const eyes = paper || bright ? null : scleraWhite(data, w, h, regions.eyes, rawSkin);
  const light: Light = paper ? { kind: 'paper', white: paper } : bright ? { kind: 'auto', white: bright, from: 'bright' } : eyes ? { kind: 'auto', white: eyes, from: 'eyes' } : null;
  return { skin: correct(rawSkin, light), lip: correct(rawLip, light), rawSkin, left, right, clipped: clippedRatio(skinPx), light };
}

/* ---------- 제품 색의 톤 ---------- */

export type ProductTone = {
  undertone?: Undertone;
  depth?: Depth;
  ho?: number;
  /** name: 브랜드가 이름에 적은 것. color: 색상값으로 이 서비스가 어림한 것 */
  basis: 'name' | 'color';
};

/** 립 색의 색상각 경계. 분홍·자주 쪽이면 쿨, 주황·코랄 쪽이면 웜. 참고값입니다. */
const LIP_COOL_BELOW = 18;
const LIP_WARM_ABOVE = 32;

/**
 * 제품 색의 톤. 브랜드가 이름에 적어 둔 것이 있으면 그것을 먼저 쓰고, 없으면 색상값으로 어림합니다.
 * 색이 거의 없는 립(무색 립밤)은 톤을 말하지 않습니다.
 */
export function productTone(shade: { name?: string; hex: string }, category: Category): ProductTone | null {
  const named = shade.name ? parseShadeName(shade.name, category) : null;
  const lin = hexToLin(shade.hex);
  const lab = lin && linToLab(lin);
  if (category === 'base') {
    const byColor = lab ? toneOf(lab) : null;
    if (!named && !byColor) return null;
    if (named?.undertone && named.depth) return { ...named, basis: 'name' };
    return { undertone: named?.undertone ?? byColor?.undertone, depth: named?.depth ?? byColor?.depth, ho: named?.ho, basis: named ? 'name' : 'color' };
  }
  if (named?.undertone) return { undertone: named.undertone, basis: 'name' };
  if (!lab || Math.hypot(lab[1], lab[2]) < 12) return null;
  const h = hueAngle(lab);
  const hh = h > 180 ? h - 360 : h; // 자주색 쪽은 음수로
  return { undertone: hh <= LIP_COOL_BELOW ? 'cool' : hh >= LIP_WARM_ABOVE ? 'warm' : 'neutral', basis: 'color' };
}

/** '쿨(붉은 기) · 21호 · 이름 기준'처럼 화면에 쓰는 말 */
export function productToneText(t: ProductTone | null, category: Category): string {
  if (!t) return '톤을 알 수 없어요';
  const lipWord: Record<Undertone, string> = { warm: '웜(주황·코랄 쪽)', neutral: '뉴트럴', cool: '쿨(분홍·자주 쪽)' };
  const parts = [
    t.undertone && (category === 'lip' ? lipWord[t.undertone] : UNDERTONE_LABEL[t.undertone]),
    t.ho ? `${t.ho}호` : t.depth && DEPTHS.find((d) => d.id === t.depth)!.label,
  ].filter(Boolean);
  return `${parts.join(' · ')} (${t.basis === 'name' ? '이름 기준' : '색으로 어림'})`;
}

/* ---------- 백테스트: 같은 얼굴이 조명마다 같은 결과를 내는지 ---------- */

/** 여러 번 잰 색이 평균에서 가장 멀리 벗어난 정도(ΔE00). 작을수록 일관됩니다. 한 장이면 0 */
export function spread(labs: Lab[]): number {
  if (labs.length < 2) return 0;
  const mean = [0, 1, 2].map((i) => labs.reduce((s, l) => s + l[i], 0) / labs.length) as Lab;
  return Math.round(Math.max(...labs.map((l) => deltaE(l, mean))) * 10) / 10;
}
/** 가장 많이 나온 값과, 그 값이 나온 비율 0~1 */
export function agreement(values: string[]): { top: string; ratio: number } | null {
  if (!values.length) return null;
  const count = new Map<string, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  const [top, n] = [...count].sort((a, b) => b[1] - a[1])[0];
  return { top, ratio: n / values.length };
}
/** 파일 이름에서 사람(묶음) 이름을 읽습니다. '민지_창가.jpg' → '민지'. 구분 기호가 없으면 '전체' */
export const groupOf = (fileName: string) => /^([^_\-\s.]+)[_\-\s]/.exec(fileName)?.[1] ?? '전체';

/* ---------- 내 피부에 맞는 호수 고르기 ---------- */

export type ShadeFit = { code: string; name: string; tone: ProductTone; /** 0이면 호수와 톤이 모두 맞음. 클수록 멉니다 */ gap: number; why: string };

/**
 * 내 피부(호수 눈금 위의 자리와 톤)에 가까운 순으로 베이스 호수를 줄 세웁니다. 호수의 밝기와 톤은 productTone으로 읽습니다.
 * 호수 차이를 톤 차이보다 크게 봅니다. 호수를 읽을 수 없는 것은 색상값으로 어림하고, 그것도 없으면 뺍니다.
 */
export function fitShades(skin: { ho: number; undertone: Undertone }, shades: { code: string; name: string; hex?: string }[]): ShadeFit[] {
  return shades
    .flatMap((s) => {
      const tone = productTone({ name: `${s.code} ${s.name}`, hex: s.hex ?? '' }, 'base');
      const lin = s.hex ? hexToLin(s.hex) : null;
      const ho = tone?.ho ?? (lin ? toneOf(linToLab(lin)).hoValue : null);
      if (!tone || ho === null) return [];
      const diff = ho - skin.ho;
      const step = Math.abs(diff) / 2;
      const under = !tone.undertone || tone.undertone === skin.undertone ? 0 : tone.undertone === 'neutral' || skin.undertone === 'neutral' ? 1 : 2;
      const side = diff < 0 ? '밝아요' : '어두워요';
      const why =
        step < 0.75 ? (under === 0 ? (tone.undertone ? '호수와 톤이 맞아요' : '호수가 맞아요') : '호수는 맞고 톤이 조금 달라요')
        : step < 1.5 ? `한 호수 ${side}${under ? ', 톤도 조금 달라요' : ''}`
        : `두 호수 넘게 ${side}`;
      return [{ code: s.code, name: s.name, tone, gap: Math.round((step * 3 + under) * 10) / 10, why }];
    })
    .sort((a, b) => a.gap - b.gap);
}
