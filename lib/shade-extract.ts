/**
 * 판매처 상품명에서 호수와 색 이름을 읽습니다. scripts/shades.ts가 씁니다.
 *
 * GenRank에는 제품의 호수 정보가 없어서, GenRank가 알려 준 제품 이름으로 쇼핑 검색을 하고
 * 결과 상품명에 적힌 호수를 모읍니다. 한 판매글에만 나온 것은 오타나 다른 제품일 수 있어 버립니다.
 * 색상값은 여기서 얻지 못합니다. 밝기와 톤은 lib/shade.ts의 parseShadeName이 이름에서 읽습니다.
 */
import type { Category } from './types';

export type Found = { code: string; name: string; count: number };

/** 검색 API가 넣는 <b> 태그와 문자 참조를 뺍니다 */
export const cleanTitle = (t: string) =>
  t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

const squash = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
/** 제품 이름에서 꼭 있어야 하는 낱말. 기호와 한 글자 낱말은 뺍니다. */
export const coreWords = (productName: string) => productName.split(/[\s\-–·/()[\]]+/).map(squash).filter((w) => w.length >= 2);
/** 상품명이 이 제품의 판매글인지. 제품 이름의 낱말이 모두 들어 있어야 합니다. */
export function isListingOf(title: string, productName: string) {
  const t = squash(title);
  const words = coreWords(productName);
  return words.length > 0 && words.every((w) => t.includes(w));
}

/** 색 이름이 아닌 말 */
const STOP = /^(리필|본품|기획|세트|단품|증정|택|정품|쿠션|파운데이션|틴트|립|컬러|색상|호|종|개|본품리필|리필포함|한정|신상|신규|new|spf\d*|pa)$/i;
const BASE_CODE = /(?<![0-9A-Za-z.])(\d{2}(?:\.5)?[NCPWY]\d?|[NCPWY]\d{2}|\d{2}\s?호)(?![0-9A-Za-z])(?:\s+([가-힣]{2,8}))?/gi;
const LIP_CODE = /(?<![0-9A-Za-z.])#?(\d{1,2})\s?호?\s+([가-힣]{2,8}(?:\s[가-힣]{1,6})?)/g;

function codesIn(title: string, productName: string, category: Category): { code: string; name: string }[] {
  const out: { code: string; name: string }[] = [];
  if (category === 'base') {
    for (const m of title.matchAll(BASE_CODE)) {
      const code = m[1].toUpperCase().replace(/\s/g, '');
      const ho = Number(/\d{2}/.exec(code)![0]);
      if (ho < 13 || ho > 33) continue;
      out.push({ code, name: m[2] && !STOP.test(m[2]) ? m[2] : '' });
    }
  } else {
    // 제품 이름 뒤쪽만 봅니다. 앞쪽 숫자(용량, 행사)는 색 번호가 아닙니다.
    const words = coreWords(productName);
    const last = words[words.length - 1];
    const at = last ? title.toLowerCase().replace(/\s/g, ' ').lastIndexOf(last.slice(-2)) : -1;
    for (const m of title.slice(Math.max(0, at)).matchAll(LIP_CODE)) {
      const name = m[2].split(' ').filter((w) => !STOP.test(w)).join(' ');
      if (!name) continue;
      out.push({ code: m[1].padStart(2, '0'), name });
    }
  }
  return out;
}

/**
 * 여러 판매글의 상품명에서 이 제품의 호수를 모읍니다. min개 이상의 판매글에 나온 것만 남깁니다.
 * 이름은 가장 자주 나온 것을 씁니다. 호수 순으로 돌려줍니다.
 */
export function extractShades(titles: string[], productName: string, category: Category, min = 2): Found[] {
  const seen = new Map<string, { count: number; names: Map<string, number> }>();
  for (const raw of titles) {
    const title = cleanTitle(raw);
    if (!isListingOf(title, productName)) continue;
    const mine = new Map(codesIn(title, productName, category).map((c) => [c.code, c.name]));
    for (const [code, name] of mine) {
      const e = seen.get(code) ?? { count: 0, names: new Map() };
      e.count++;
      if (name) e.names.set(name, (e.names.get(name) ?? 0) + 1);
      seen.set(code, e);
    }
  }
  return [...seen]
    .filter(([, e]) => e.count >= min)
    .map(([code, e]) => ({ code, name: [...e.names].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '', count: e.count }))
    .sort((a, b) => a.code.localeCompare(b.code, 'ko', { numeric: true }));
}
