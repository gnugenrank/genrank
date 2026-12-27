/**
 * 색 겹침 기능에 필요한 데이터 가운데 GenRank에 없는 것을 채웁니다.
 *
 *   npm run shades            # 받아서 data/shades.json, data/tone-picks.json을 고침
 *   npm run shades -- --dry   # 파일을 고치지 않고 무엇을 찾았는지만 출력
 *
 * 흐름: GenRank가 알려 준 제품(이번 주 AI 2곳 이상이 꼽은 립과 베이스)
 *       → 네이버 쇼핑 검색으로 그 제품의 판매글 상품명을 받음 → 상품명에서 호수를 읽음(lib/shade-extract.ts)
 *       → data/shades.json에 auto: true로 넣음. 밝기와 톤은 화면이 호수 이름에서 읽음.
 *     + GenRank의 톤 질문(쿨톤 립)을 받아 data/tone-picks.json에 넣음.
 *
 * - 사람이 확인해 넣은 항목(auto가 없는 것)은 덮어쓰지 않습니다.
 * - 색상값(hex)은 얻지 못합니다. 상품명에는 색이 없기 때문입니다.
 * - 키: NAVER_CLIENT_ID, NAVER_CLIENT_SECRET (호수), GENRANK_API_KEY (톤 질문, 1건). 없는 쪽은 건너뜁니다.
 * - 자동으로 읽은 것이라 틀릴 수 있습니다. 출력된 목록을 보고 이상한 항목은 지우거나 직접 고쳐 auto를 빼 주세요.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MIN_AI } from '../lib/config';
import { getQuestionResults } from '../lib/genrank-api';
import { searchShop, shopSearchUrl } from '../lib/naver-api';
import { hasShades, type ShadeFile } from '../lib/shade';
import { extractShades } from '../lib/shade-extract';
import { TONE_QUESTIONS, toPicks, type TonePicks } from '../lib/tone-picks';
import type { Catalog } from '../lib/types';

const ROOT = resolve(import.meta.dirname, '..');
const read = <T>(p: string) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')) as T;
const write = (p: string, v: unknown) => writeFileSync(resolve(ROOT, p), JSON.stringify(v, null, 2) + '\n');
if (existsSync(resolve(ROOT, '.env.local'))) process.loadEnvFile(resolve(ROOT, '.env.local'));
const DRY = process.argv.includes('--dry');
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

/** 이번 주 AI 2곳 이상이 꼽은 립과 베이스 제품 */
export function targets(catalog: Catalog) {
  const ids = new Set(Object.values(catalog.questions).flatMap((q) => q.items.filter((i) => i.aiCount >= MIN_AI).map((i) => i.productId)));
  return [...ids].map((id) => catalog.products[id]).filter((p) => p && hasShades(p.category));
}

async function shades(catalog: Catalog) {
  if (!process.env.NAVER_CLIENT_ID || !process.env.NAVER_CLIENT_SECRET) {
    console.log('호수: NAVER_CLIENT_ID와 NAVER_CLIENT_SECRET이 없어 건너뜁니다. https://developers.naver.com 에서 검색 API 키를 받아 .env.local에 넣어 주세요.');
    return;
  }
  const file = read<ShadeFile>('data/shades.json');
  const list = targets(catalog);
  console.log(`호수: 립과 베이스 제품 ${list.length}개를 찾습니다.`);
  let added = 0;
  for (const p of list) {
    if (file.products[p.id] && !file.products[p.id].auto) {
      console.log(`  = ${p.name}: 직접 확인한 항목이 있어 그대로 둡니다.`);
      continue;
    }
    const res = await searchShop(p.name);
    const found = extractShades(res.items.map((i) => i.title), p.name, p.category as 'lip' | 'base');
    if (!found.length) {
      delete file.products[p.id];
      console.log(`  - ${p.name}: 판매글 ${res.items.length}개에서 호수를 찾지 못했어요.`);
      continue;
    }
    file.products[p.id] = { listedAs: p.name, source: '네이버 쇼핑 검색의 판매글 상품명', url: shopSearchUrl(p.name), checkedAt: today(), auto: true, shades: found.map(({ code, name }) => ({ code, name })) };
    added++;
    console.log(`  + ${p.name}: ${found.map((f) => `${f.code}${f.name ? ' ' + f.name : ''}(${f.count})`).join(', ')}`);
  }
  console.log(`호수: ${added}개 제품을 채웠습니다.${DRY ? ' (--dry라 파일은 그대로)' : ''}`);
  if (!DRY) write('data/shades.json', file);
}

async function tonePicks() {
  if (!process.env.GENRANK_API_KEY) {
    console.log('톤 질문: GENRANK_API_KEY가 없어 건너뜁니다.');
    return;
  }
  const res = await getQuestionResults(TONE_QUESTIONS.map((q) => q.slug));
  if (res.missing?.length) console.warn(`  없는 질문: ${res.missing.join(', ')}`);
  const out: TonePicks = { week: res.results[0]?.week_start ?? null, questions: res.results.map((r) => toPicks(r, TONE_QUESTIONS.find((q) => q.slug === r.question.slug)?.undertone ?? 'cool')) };
  for (const q of out.questions) console.log(`톤 질문: ‘${q.text}’ AI ${q.aiTotal}곳, 제품 ${q.items.length}개 (2곳 이상 ${q.items.filter((i) => i.aiCount >= MIN_AI).length}개)`);
  if (!DRY && out.questions.length) write('data/tone-picks.json', out);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const catalog = read<Catalog>('data/catalog.json');
  shades(catalog)
    .then(tonePicks)
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
