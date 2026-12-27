/**
 * 색 겹침. 립과 베이스 제품의 호수(색상)가 얼마나 가까운지 셉니다.
 *
 * 쓰임 겹침(lib/check.ts)과 따로 둡니다. 판정 세 가지는 바꾸지 않고, 그 옆에 붙이는 근거입니다.
 * 색상값은 data/shades.json에 출처를 확인한 것만 넣습니다. 없으면 견주지 않고 모른다고 답합니다.
 * 색 차이는 CIEDE2000(ΔE00)으로 셉니다. 화면 색 기준이라 입술이나 피부에 올린 발색과는 다를 수 있습니다.
 */
import type { Depth, Undertone } from './tone';
import type { Category } from './types';

export type Shade = {
  /** 호수나 색 번호. 예: '03', '21N' */
  code: string;
  /** 색 이름. 예: '로즈' */
  name: string;
  /** 대표 색 '#RRGGBB'. 호수 이름만 확인하고 색은 확인하지 못했으면 비웁니다. */
  hex?: string;
  /** 덧붙이는 말. 밝기와 톤을 읽는 데는 쓰지 않습니다. */
  note?: string;
};

export type ShadeEntry = {
  listedAs: string;
  /** 출처와 이름이 다를 때 등 덧붙이는 말 */
  note?: string;
  source: string;
  url: string;
  /** 'YYYY-MM-DD' */
  checkedAt: string;
  /** true면 scripts/shades.ts가 판매처 상품명에서 자동으로 읽은 것. 사람이 확인해 넣은 항목은 덮어쓰지 않습니다. */
  auto?: boolean;
  shades: Shade[];
};

/** data/shades.json. 키는 catalog.json의 제품 id */
export type ShadeFile = { _doc?: string; products: Record<string, ShadeEntry> };

/** 색을 견주는 종류. 나머지 종류는 색이 쓰임을 가르지 않습니다. */
export const SHADE_CATEGORIES: Category[] = ['lip', 'base'];
export const hasShades = (c: Category) => SHADE_CATEGORIES.includes(c);

export type Lab = [number, number, number];

/** '#RRGGBB'나 '#RGB'만 받습니다. 다른 형식은 null */
export function parseHex(hex: unknown): [number, number, number] | null {
  const m = typeof hex === 'string' ? /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim()) : null;
  if (!m) return null;
  const s = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];
}

/** sRGB(0~255) → CIELAB (D65) */
export function rgbToLab([r, g, b]: [number, number, number]): Lab {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export const hexToLab = (hex: unknown): Lab | null => {
  const rgb = parseHex(hex);
  return rgb ? rgbToLab(rgb) : null;
};

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** CIEDE2000 색 차이. 0이면 같은 색이고, 클수록 다릅니다. */
export function deltaE([L1, a1, b1]: Lab, [L2, a2, b2]: Lab): number {
  const Cab = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cab ** 7 / (Cab ** 7 + 25 ** 7)));
  const [ap1, ap2] = [(1 + G) * a1, (1 + G) * a2];
  const [C1, C2] = [Math.hypot(ap1, b1), Math.hypot(ap2, b2)];
  const hue = (b: number, a: number) => (b === 0 && a === 0 ? 0 : (deg(Math.atan2(b, a)) + 360) % 360);
  const [h1, h2] = [hue(b1, ap1), hue(b2, ap2)];

  const dL = L2 - L1;
  const dC = C2 - C1;
  let dh = 0;
  if (C1 * C2 !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin(rad(dh / 2));

  const Lm = (L1 + L2) / 2;
  const Cm = (C1 + C2) / 2;
  let hm = h1 + h2;
  if (C1 * C2 !== 0) {
    if (Math.abs(h1 - h2) <= 180) hm = (h1 + h2) / 2;
    else hm = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  }
  const T =
    1 - 0.17 * Math.cos(rad(hm - 30)) + 0.24 * Math.cos(rad(2 * hm)) + 0.32 * Math.cos(rad(3 * hm + 6)) - 0.2 * Math.cos(rad(4 * hm - 63));
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const Sc = 1 + 0.045 * Cm;
  const Sh = 1 + 0.015 * Cm * T;
  const Rt = -Math.sin(rad(2 * dTheta)) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

/**
 * 색 차이를 말로 바꾸는 기준. 이 서비스가 정한 값입니다.
 * ΔE00 2 안팎부터 나란히 놓아야 구분되므로, 3 미만은 '거의 같은 색'으로 봅니다.
 */
export const SAME_BELOW = 3;
export const CLOSE_BELOW = 6;

export type ShadeLevel = 'same' | 'close' | 'different';
export const shadeLevel = (dE: number): ShadeLevel => (dE < SAME_BELOW ? 'same' : dE < CLOSE_BELOW ? 'close' : 'different');

export type ShadeCompare = { deltaE: number; level: ShadeLevel };

/** 두 색을 견줍니다. 색상값을 읽지 못하면 null (모른다고 답합니다). */
export function compareHex(a: unknown, b: unknown): ShadeCompare | null {
  const [la, lb] = [hexToLab(a), hexToLab(b)];
  if (!la || !lb) return null;
  const d = Math.round(deltaE(la, lb) * 10) / 10;
  return { deltaE: d, level: shadeLevel(d) };
}

/** 확인한 호수 목록. 색상값이 없는 호수도 들어 있습니다. 깨진 색상값은 없는 것으로 봅니다. */
export function shadesOf(file: ShadeFile, productId: string): Shade[] {
  return (file.products[productId]?.shades ?? [])
    .filter((s) => s && typeof s.code === 'string' && s.code)
    .map((s) => (s.hex && !parseHex(s.hex) ? { code: s.code, name: s.name } : s));
}
/** 색상값까지 확인한 호수만. 색을 견줄 때 씁니다. */
export const colorShadesOf = (file: ShadeFile, productId: string) => shadesOf(file, productId).filter((s): s is Shade & { hex: string } => !!s.hex);

export type ShadePick = { productId: string; code: string };
type ColorShade = Shade & { hex: string };
export type ShadeMatch = ShadeCompare & { candidate: ColorShade; own: ColorShade; ownProductId: string };

/**
 * 살 색과 가장 가까운 가진 색을 찾습니다.
 * 살 색이나 가진 색 가운데 확인한 색상값이 하나도 없으면 null입니다.
 */
export function closestOwned(file: ShadeFile, candidate: ShadePick, owned: ShadePick[]): ShadeMatch | null {
  const find = (p: ShadePick) => colorShadesOf(file, p.productId).find((s) => s.code === p.code);
  const cand = find(candidate);
  if (!cand) return null;
  let best: ShadeMatch | null = null;
  for (const o of owned) {
    const own = find(o);
    const r = own && compareHex(cand.hex, own.hex);
    if (own && r && (!best || r.deltaE < best.deltaE)) best = { ...r, candidate: cand, own, ownProductId: o.productId };
  }
  return best;
}

/** 화면에 쓰는 문장. 판정 이름은 바꾸지 않고 색에 관한 말만 덧붙입니다. */
export function shadeSentence(r: ShadeCompare | null): string {
  if (!r) return '색은 아직 비교할 수 없어요. 확인한 색상값이 없어요.';
  if (r.level === 'same') return '가진 색과 거의 같은 색이에요. 나란히 발라도 구분하기 어려워요.';
  if (r.level === 'close') return '가진 색과 비슷한 색이에요. 나란히 바르면 차이가 보여요.';
  return '가진 색과 다른 색이에요.';
}

/* ---------- 이름에서 읽는 밝기와 톤 ---------- */

export type NameTone = { ho?: number; depth?: Depth; undertone?: Undertone };

/** 호수(13~33)를 밝기 단계로. lib/tone.ts의 DEPTHS와 같은 구간이고, 브랜드마다 달라 참고값입니다. */
export const depthOfHo = (ho: number): Depth => (ho <= 15 ? 'fair' : ho <= 19 ? 'light' : ho <= 22 ? 'medium' : ho <= 24 ? 'tan' : 'deep');

const LETTER: Record<string, Undertone> = { N: 'neutral', C: 'cool', P: 'cool', W: 'warm', Y: 'warm' };
const WORDS: [RegExp, Undertone][] = [
  [/뉴트럴|neutral/i, 'neutral'],
  [/쿨(?!링)|cool/i, 'cool'],
  [/웜|warm/i, 'warm'],
];

/**
 * 호수나 색 이름에 적힌 밝기와 톤을 읽습니다. 예: '21N' → 21호, 뉴트럴. '07 쿨 로즈 업' → 쿨.
 * 브랜드가 적어 둔 것만 읽고 짐작하지 않습니다. 읽을 것이 없으면 null입니다.
 *  - 베이스: 13~33 사이의 호수와, 숫자에 붙은 글자(N 뉴트럴, C·P 쿨, W·Y 웜)
 *  - 립과 베이스 공통: '쿨', '웜', '뉴트럴'이라는 말
 * 립의 색 번호(07, 21)는 밝기가 아니므로 호수로 읽지 않습니다.
 */
export function parseShadeName(name: string, category: Category): NameTone | null {
  const out: NameTone = {};
  if (category === 'base') {
    const m = /(?<![\d.])([NCPWY])?(\d{2})(?:\.5)?(?!\d)\s*([NCPWY])?(?![A-Za-z])/i.exec(name);
    const ho = m ? Number(m[2]) : NaN;
    if (m && ho >= 13 && ho <= 33) {
      out.ho = ho;
      out.depth = depthOfHo(ho);
      const letter = (m[3] ?? m[1])?.toUpperCase();
      if (letter) out.undertone = LETTER[letter];
    }
  }
  if (!out.undertone) out.undertone = WORDS.find(([re]) => re.test(name))?.[1];
  if (!out.undertone) delete out.undertone;
  return Object.keys(out).length ? out : null;
}
