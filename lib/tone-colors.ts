/**
 * /recommendBySkin이 브랜드 페이지에서 받아 저장해 둔 호수별 색(app/recommendBySkin/_lip/*.json)을 /tone의 제품 목록에 더합니다.
 * 같은 색을 두 곳에서 따로 관리하지 않으려고 그 파일을 읽기만 합니다. 화면 색에서 뽑은 참고색이고 실제 발색을 잰 값이 아닙니다.
 */
import { parseHex, type Shade } from './shade';

export type SavedColors = Record<string, { url?: string; shades?: { label?: string; color?: string; method?: string }[] }>;
export type ColorProduct = { id: string; name: string; category: 'lip' | 'base'; shades: Shade[]; source: string; url: string; auto: boolean };

export const COLOR_NOTE = '브랜드 페이지의 화면 색에서 뽑은 참고색이에요. 실제 발색과 다를 수 있어요.';

/** '13N1 PORCELAIN' → 13N1 + PORCELAIN, '#03 멜로우 피치' → 03 + 멜로우 피치, 'Pink Shocking' → 그대로 */
export function splitLabel(label: string): { code: string; name: string } {
  const text = label.trim().replace(/\s+/g, ' ');
  const m = /^#?((?:No\.)?[A-Za-z]{0,2}\d[\w.]*)\s+(.+)$/.exec(text);
  return m ? { code: m[1], name: m[2] } : { code: text.replace(/^#/, ''), name: '' };
}
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/**
 * 이미 있는 목록(own)에 저장된 색을 더합니다.
 * - 같은 제품이 있으면 호수 번호가 같은 것에만 색을 채우고, 이름과 출처는 그대로 둡니다. 이미 색이 있으면 바꾸지 않습니다.
 * - 없는 제품은 GenRank 목록에 있는 립·베이스 제품일 때만 새로 넣습니다.
 */
export function withSavedColors(own: ColorProduct[], saved: SavedColors, byName: Record<string, { id: string; category: string }>): ColorProduct[] {
  const out = own.map((p) => ({ ...p, shades: p.shades.map((s) => ({ ...s })) }));
  for (const [name, entry] of Object.entries(saved)) {
    const p = byName[name];
    if (!p || (p.category !== 'lip' && p.category !== 'base') || !entry?.url) continue;
    const shades = (entry.shades ?? []).flatMap((s) => (s?.label && s.color && parseHex(s.color) ? [{ ...splitLabel(s.label), hex: s.color.toLowerCase() }] : []));
    if (!shades.length) continue;
    const mine = out.find((x) => x.id === p.id);
    if (mine) {
      for (const s of mine.shades) if (!s.hex) s.hex = shades.find((x) => x.code.toUpperCase() === s.code.toUpperCase())?.hex;
      continue;
    }
    out.push({ id: p.id, name, category: p.category, shades, source: host(entry.url), url: entry.url, auto: true });
  }
  return out;
}
