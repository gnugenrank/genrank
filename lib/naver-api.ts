/**
 * 네이버 쇼핑 검색 API. scripts/shades.ts가 제품의 호수 이름을 모을 때만 부릅니다.
 *
 *   GET https://openapi.naver.com/v1/search/shop.json?query=…&display=100
 *
 * 키(NAVER_CLIENT_ID, NAVER_CLIENT_SECRET)는 .env.local에만 넣습니다. 브라우저 코드에서 import하지 마세요.
 * 쓰는 항목은 상품명(title)뿐입니다. 가격과 사진은 가져오지 않습니다.
 */
export type ShopRes = { total: number; items: { title: string; link: string; mallName?: string; brand?: string }[] };

const GAP_MS = 150;
let lastCall = 0;

export async function searchShop(query: string, display = 100): Promise<ShopRes> {
  const wait = lastCall + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const url = new URL('https://openapi.naver.com/v1/search/shop.json');
  url.searchParams.set('query', query);
  url.searchParams.set('display', String(display));
  const res = await fetch(url, {
    headers: { 'X-Naver-Client-Id': process.env.NAVER_CLIENT_ID ?? '', 'X-Naver-Client-Secret': process.env.NAVER_CLIENT_SECRET ?? '' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`네이버 쇼핑 검색 ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as ShopRes;
}

/** 사람이 확인할 때 여는 검색 주소 */
export const shopSearchUrl = (query: string) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(query)}`;
