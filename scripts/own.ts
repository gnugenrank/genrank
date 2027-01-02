/**
 * AI 답에 "집에 있는 것부터 쓰라"는 말이 있는지 원문에서 셉니다. API는 부르지 않고, 받아 둔 주(data/.cache)만 읽습니다.
 *   npx tsx scripts/own.ts          data/own.json 만들기
 *   npx tsx scripts/own.ts --list   낱말이 걸린 문장을 모두 적기. 0편이라는 말은 이 문장들을 사람이 읽고 확인해야 합니다
 *
 * 0편이 낱말을 좁게 잡은 탓이 아닌지 보려고 셋으로 나눠 셉니다.
 *   FIRST  있는 것부터 쓰라, 새로 사지 말라
 *   NEAR   거기까지는 아니지만 이미 가진 제품을 살피라는 말. 화면에 원문을 그대로 보여 줍니다
 *   ASKS   추천을 더 맞추려고 지금 쓰는 제품을 알려 달라는 말
 *   STOCK  쟁여 두기 좋다는 말
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Own, OwnQuote } from '../lib/types';

const THING = '(?:것|거|걸|제품|화장품|스킨|토너|세럼|앰플|크림|선크림|쿠션|파운데이션|틴트|립밤|마스카라|클렌저|클렌징\\S*)';
export const FIRST = [
  new RegExp(`(?:있는|있던|쓰던|쓰시던|남은|가진|기존|사용하던|사용 중인|쓰고 있는)\\s*${THING}[을를은는]?\\s*(?:부터|먼저|마저|다)\\s*(?:다\\s*)?(?:쓰|써|비우|사용)`),
  /다\s*(?:쓰고|쓴\s*(?:뒤|후|다음)|비우고|비운\s*(?:뒤|후|다음)|사용한\s*(?:뒤|후|다음))에?\s*(?:나서\s*)?(?:새로\s*)?(?:사|구매|구입)/,
  /(?:새로|더|추가로|굳이|또)\s*(?:\S+\s*)?(?:사지\s*(?:않|마|말)|살\s*필요|구매하지\s*(?:않|마|말)|구매할\s*필요|구입할\s*필요)/,
];
export const NEAR = [/이미 쓰는 \S+ 있다면/, /기존 제품과 겹치지 않는지/];
export const STOCK = [/쟁여\s?(?:두기|두고)/];
/** 더 잘 추천하려고 지금 쓰는 제품을 묻는 말 */
export const ASKS = [/(?:현재|지금)\s*(?:사용|쓰)\S*\s*(?:\S+\s+){0,3}?\S*제품.*(?:알려|있는지|있거나|비교)/];
/** --list가 보여 줄 넓은 낱말 */
const WIDE = /이미 (?:있|가지|갖|쓰|사용|산 |보유|구매|잘 쓰)|집에 (?:있|남)|갖고 있|쓰던|쓰시던|사용하던|사용 중인|남은 (?:제품|화장품|것)|기존 |현재 (?:쓰|사용|가지)|지금 (?:쓰|사용|가지)|다 (?:쓰|쓴|썼|비우)|소진|계속 쓰|필요 ?없|굳이|살 필요|구매할 필요|사지 (?:않|마|말)|새로 사|충동|낭비|겹치|쟁/;

const links = (s: string) => s.replace(/\]\([^)]*\)/g, ']');
/** 답을 문장으로 나눕니다. 표와 목록은 한 줄을 한 문장으로 봅니다 */
export const sentences = (text: string) => links(text).split(/\n|(?<=[요다죠]\.)\s/).map((s) => s.replace(/[*`_#]/g, '').replace(/^[\s\-·>]+/, '').trim()).filter(Boolean);
export const find = (text: string, rules: RegExp[]) => sentences(text).find((s) => rules.some((r) => r.test(s))) ?? null;

type Row = { question: { slug: string }; responses: { model_id: string; response_text?: string | null }[] };

function main() {
  const root = resolve(fileURLToPath(import.meta.url), '../..');
  const cache = resolve(root, 'data/.cache');
  const names = (JSON.parse(readFileSync(resolve(root, 'data/history.json'), 'utf8')) as { names: Record<string, string> }).names;
  // 답 원문이 모두 있는 주만 셉니다
  const weeks = readdirSync(cache).sort();
  const slugs = (w: string) => readdirSync(resolve(cache, w)).filter((f) => f.startsWith('q-'));
  const out: Own = { weeks, answers: 0, questions: 0, first: [], near: [], asks: 0, stock: [] };
  const asked = new Set<string>();
  for (const week of weeks)
    for (const f of slugs(week)) {
      const row = JSON.parse(readFileSync(resolve(cache, week, f), 'utf8')) as Row;
      asked.add(row.question.slug);
      for (const a of row.responses) {
        const text = a.response_text?.trim();
        if (!text) continue;
        out.answers++;
        const say = (rules: RegExp[], to: OwnQuote[]) => {
          const q = find(text, rules);
          if (q) to.push({ week, slug: row.question.slug, ai: names[a.model_id] ?? a.model_id, q });
        };
        say(FIRST, out.first);
        say(NEAR, out.near);
        say(STOCK, out.stock);
        if (find(text, ASKS)) out.asks++;
        if (process.argv.includes('--list')) for (const s of sentences(text)) if (WIDE.test(s)) console.log(`${week} ${names[a.model_id] ?? a.model_id} ${row.question.slug}: ${s}`);
      }
    }
  out.questions = asked.size;
  if (process.argv.includes('--list')) return;
  writeFileSync(resolve(root, 'data/own.json'), `${JSON.stringify(out, null, 1)}\n`);
  console.log(`답 ${out.answers}편: 있는 것부터 쓰라 ${out.first.length}편, 비슷한 말 ${out.near.length}편, 쓰는 제품을 묻는 말 ${out.asks}편, 쟁여 두기 ${out.stock.length}편`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
