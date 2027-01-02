/**
 * README의 <!-- 자동:이름 --> 와 <!-- /자동 --> 사이를 이번 주 데이터로 다시 씁니다. API는 부르지 않습니다.
 *   npm run readme            README 고치기
 *   npm run readme -- --check 고칠 것이 있으면 실패 (하네스가 씁니다)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import rawCatalog from '../data/catalog.json';
import { category, count, start, thick } from '../app/layers/start';
import { overlaps } from '../lib/check';
import { categoryLabel, questionCategory } from '../lib/config';
import { findRun, follow, headline, summary, unitOf } from '../lib/followed';
import { josa } from '../lib/josa';
import { shortDate } from '../lib/later';
import { layers, spanText } from '../lib/layers';
import { lipMirror } from '../lib/mirrors';
import { only, thing } from '../lib/only';
import rawOwn from '../data/own.json';
import { shortQ } from '../lib/recommend';
import { percent, stay } from '../lib/stay';
import type { Catalog } from '../lib/types';
import { asked, average, weekly } from '../lib/weekly';

const catalog = rawCatalog as Catalog;
const ask = (slug: string) => shortQ(catalog.questions[slug].text);
const n = (x: number) => x.toLocaleString('en-US');
const lead = headline(catalog).start;
const kind = questionCategory(lead.slug);
const pile = follow(findRun(lead.slug, lead.ai)!).bought.length;
const lip = lipMirror();
const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
const lines = (cells: number) => `|${'---|'.repeat(cells)}`;
const all = Object.values(weekly.questions);
const pairs = overlaps(catalog);

const blocks: Record<string, string> = {
  발견: [
    `- **AI 답 ${n(rawOwn.answers)}편에 "집에 있는 것부터 쓰라"는 답은 ${rawOwn.first.length}편, "쟁여 두기 좋다"는 답은 ${rawOwn.stock.length}편입니다.** 화장품 질문 ${rawOwn.questions}개를 8주 동안 물은 답 전문에서 셌습니다(${shortDate(rawOwn.weeks[0])}~${shortDate(rawOwn.weeks.at(-1)!)} 주). 가장 가까운 ${rawOwn.near.length}편도 "교체해 보세요", "픽서만 추가" 정도입니다. 원문은 [\`/found\`](app/found/page.tsx), 세는 규칙은 [\`scripts/own.ts\`](scripts/own.ts)에 있습니다. 그래서 한 겹이 그 말을 대신 합니다.`,
    `- **${only.ai}가 "하나만 고르면"이라던 ${thing(catalog.questions[only.questions[0].slug].text)}, 8주 동안 ${only.questions[0].kinds}개.** ${only.questions[0].picks.map((p) => p.name.split(/\s+/)[0]).join(' → ')} (${shortDate(only.weeks[0])}~${shortDate(only.weeks.at(-1)!)} 주). 이 AI는 답 ${only.answers}편 중 ${only.said}편에서 "하나만 고르면"이라고 했고, 다른 AI ${only.others.ais}곳은 ${only.others.answers}편 중 ${only.others.said}편입니다([\`Only.tsx\`](components/landing/Only.tsx), 세는 규칙 [\`scripts/only.ts\`](scripts/only.ts)).`,
    `- **AI 말대로 산 ${categoryLabel(category)} ${count}${unitOf(category)}, 얼굴에 다 바르면 ${thick}.** ${start.ai}가 '${ask(start.slug)}'에 맨 먼저 꼽은 제품을 8주 동안 매번 샀을 때입니다. ${category === 'cream' ? '많이 바르는 사람도 다 쓰는 데' : '하루 한 번 얼굴에만 바르면'} ${spanText(layers(category, count).days)} 걸립니다([\`/layers\`](app/layers/page.tsx)).`,
    ...(lip ? [`- **8주 동안 맨 먼저 꼽힌 립은 ${lip.picks.length}개, 고를 색은 ${lip.colors}가지.** ${lip.ai}가 '${ask(lip.slug)}'에 꼽은 것 가운데 색을 확인한 립입니다. 색마다 얼굴에 입혀 봅니다([\`/recommendBySkin\`](app/recommendBySkin/page.tsx)).`] : []),
    `- **한 질문에 8주 동안 나온 화장품은 평균 ${average.total}개, 매주 나온 건 ${average.every}개입니다.** '${ask(lead.slug)}'은 ${asked(lead.slug).total}개 중 ${asked(lead.slug).every.length}개이고, ${lead.ai} 말대로 샀다면 ${categoryLabel(kind)}${josa(categoryLabel(kind), '이', '가')} ${pile}${unitOf(kind)} 쌓입니다.`,
    '',
    `${shortDate(weekly.weeks[0])}~${shortDate(weekly.weeks.at(-1)!)} 주 측정, 출처 [GenRank.com](https://www.genrank.com). 실제 구매가 아니라 지난 답으로 해 본 가정입니다. 이 숫자는 새 주마다 [\`scripts/readme.ts\`](scripts/readme.ts)가 다시 씁니다. 세는 법과 한계는 [JUDGMENT.md](docs/JUDGMENT.md)에 있습니다.`,
  ].join('\n'),
  기록: [
    `**한 질문에 8주 동안 나온 화장품은 평균 ${average.total}개, 매주 나온 건 ${average.every}개입니다.** 질문 ${average.questions}개에서 8번 모두 잰 AI ${weekly.ais}곳만 셌습니다(합계 ${n(all.reduce((s, q) => s + q.total, 0))}개 중 ${n(all.reduce((s, q) => s + q.every.length, 0))}개). 비슷한 이름을 합쳐 센 값입니다(\`scripts/weekly.ts\`). 매주 나온다고 더 좋은 제품이라는 뜻은 아닙니다.`,
    '',
    `**AI 말대로 매번 샀다면 몇 개가 쌓일지 질문마다 다릅니다.** AI와 질문을 짝지은 ${summary.runs}가지에서 평균 ${summary.average.toFixed(2)}개, 3개 이상 ${summary.three}가지, 1개 ${summary.one}가지였습니다. 질문마다 공유할 수 있는 주소(\`/if/{질문}\`)가 있습니다.`,
    '',
    `**AI 1곳만 추천한 화장품은 다음 주에 ${percent(stay.next[0])}%만 남습니다.** 같은 질문의 8주 기록(${shortDate(stay.weeks[0])}~${shortDate(stay.weeks.at(-1)!)} 주)을 이어 보고, 이번 주에 꼽힌 제품이 다음 주에도 꼽혔는지 셌습니다(\`scripts/history.ts\`). API의 \`/questions/{질문}/history\`는 지금 상위 10개의 기록만 주므로, 사라진 제품까지 세려면 지난 주의 답을 주마다 받아 이어야 합니다.`,
    '',
    row(['이번 주에 꼽은 AI', '1곳', '2곳', '3곳 이상']),
    lines(4),
    row(['다음 주에도 꼽힌 횟수', ...stay.next.map((r) => `${n(r.stayed)}/${n(r.from)}`)]),
    row(['비율', ...stay.next.map((r) => `${percent(r)}%`)]),
  ].join('\n'),
  겹침: [row(['종류', ...pairs.map((o) => o.label)]), lines(pairs.length + 1), row(['같은 질문의 답인 짝', ...pairs.map((o) => `${o.shared}/${o.pairs}`)]), row(['비율', ...pairs.map((o) => `${Math.round(o.ratio * 100)}%`)])].join('\n'),
};

const file = 'README.md';
const before = readFileSync(file, 'utf8');
const eol = before.includes('\r\n') ? '\r\n' : '\n';
let after = before.replaceAll('\r\n', '\n');
for (const [name, text] of Object.entries(blocks)) {
  const re = new RegExp(`(<!-- 자동:${name} -->\n)[\\s\\S]*?(<!-- /자동 -->)`);
  if (!re.test(after)) throw new Error(`README에 자동 구역이 없음: ${name}`);
  after = after.replace(re, (_, a, b) => `${a}${text}\n${b}`);
}
after = after.replaceAll('\n', eol);
if (after === before) console.log('README가 이번 주 데이터와 같습니다.');
else if (process.argv.includes('--check')) {
  console.log('README의 숫자가 데이터와 다릅니다. npm run readme를 실행하세요.');
  process.exit(1);
} else {
  writeFileSync(file, after);
  console.log(`README를 ${catalog.weekStart} 주 숫자로 고쳤습니다.`);
}
