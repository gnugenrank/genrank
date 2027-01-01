// npx tsx tests/check.test.ts — 사기 전 확인 규칙
import assert from 'node:assert/strict';
import catalog from '../data/catalog.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { addOwned, checkPurchase, customItem, hasName, overlaps, ownSuggestions, recheck, sameLine, searchProducts, topProducts } from '../lib/check';
import { CATEGORY_IDS } from '../lib/config';
import { decodeShare, encodeShare } from '../lib/share';
import type { Catalog, Category, QuoteFile, SavedItem } from '../lib/types';

// 규칙은 작은 가짜 데이터로 하나씩 확인합니다 (실제 데이터는 매주 바뀌므로)
const P = (id: string, category: Category = 'serum') => ({ id, name: id, category });
const Q = (slug: string, items: [string, number, number[]?][]) => ({
  slug, text: `${slug} 추천해 줘`, items: items.map(([productId, aiCount, by]) => ({ productId, aiCount, aiTotal: 6, mentions4w: 0, by })),
});
const empty = Object.fromEntries(CATEGORY_IDS.map((c) => [c, []])) as unknown as Catalog['hot'];
const fake: Catalog = {
  weekStart: '2026-12-20',
  products: Object.fromEntries(['A', 'B', 'C', 'W', 'N'].map((x) => [x, P(x)])),
  questions: { q1: Q('q1', [['A', 4, [0, 1, 2, 3]], ['B', 3, [2, 3, 4]], ['W', 1, [5]]]), q2: Q('q2', [['C', 4]]) },
  hot: empty,
  rising: empty,
};
const own = (id: string, category: Category = 'serum'): SavedItem => ({ productId: id, name: id, category, status: 'own', savedAt: '' });
const cand = (id: string) => ({ productId: id, name: id, category: 'serum' as const });
const run = (id: string, saved: SavedItem[]) => checkPurchase(fake, cand(id), saved, null);
const is = (r: ReturnType<typeof run>, verdict: string, reason: string) => assert.deepEqual([r.verdict, r.reason], [verdict, reason]);

is(run('A', []), 'buy', 'empty');
is(run('A', [own('X', 'cream')]), 'buy', 'empty'); // 다른 종류는 보지 않음
is(run('A', [{ ...own('B'), status: 'want' }]), 'buy', 'empty'); // 살 예정인 것은 가진 것이 아님
is(run('A', [own('A')]), 'use', 'self');
is(run('A', [own('B')]), 'use', 'covered');
assert.deepEqual(run('A', [own('B')]).evidence, { slug: 'q1', text: 'q1', aiTotal: 6, candidate: 4, own: 3, both: 2 });
is(run('A', [own('W')]), 'use', 'weak'); // 가진 제품은 AI 1곳만 꼽음
assert.equal(run('A', [own('W')]).evidence!.both, 0); // 함께 꼽은 AI가 없으면 그대로 0
is(run('A', [own('W'), own('B')]), 'use', 'covered'); // 근거가 센 쪽이 우선
is(run('A', [own('C')]), 'buy', 'different');
is(run('W', [own('A')]), 'use', 'weak'); // 살 제품과 가진 제품을 바꿔도 같은 답
assert.deepEqual([run('W', [own('A')]).evidence!.candidate, run('W', [own('A')]).evidence!.own], [1, 4]);
is(run('W', [own('C')]), 'unsure', 'thin'); // AI 1곳만 꼽음: 겹친다고도 아니라고도 하지 않음
assert.equal(run('W', [own('C')]).evidence!.slug, 'q1'); // 그래도 어디에 나왔는지는 알림
is(run('N', [own('A')]), 'unsure', 'thin');
is(run('C', [own('W')]), 'unsure', 'faint'); // 가진 제품의 쓰임을 모르면 다르다고 하지 않음
is(run('C', [own('A'), own('W')]), 'unsure', 'faint'); // 하나라도 모르면 마찬가지
assert.equal(run('A', [own('C')]).ownEvidence!.slug, 'q2');

// 가격을 묻는 질문은 겹친다는 근거도, 다르다는 근거도 아님
const PRICE = 'beauty-serum-transactional-general';
const priced: Catalog = { ...fake, products: { ...fake.products, G: P('G'), H: P('H') }, questions: { ...fake.questions, [PRICE]: Q(PRICE, [['G', 4, [0, 1, 2, 3]], ['H', 3, [1, 2, 3]], ['C', 3, [0, 1, 2]]]) } };
const at = (id: string, o: string) => checkPurchase(priced, cand(id), [own(o)], null);
is(at('G', 'H'), 'unsure', 'price');
assert.equal(at('G', 'H').change, 'buy'); // 살 제품의 쓰임을 모르면 살 제품을 바꿔야 함
is(at('C', 'G'), 'unsure', 'price');
assert.equal(at('C', 'G').change, 'own'); // 살 제품의 쓰임을 알면 가진 쪽을 바꿔야 함
is(checkPurchase(priced, cand('A'), [own('B')], null), 'use', 'covered');
assert.equal(run('A', [own('B')]).body, '‘q1’에 AI 6곳 중 2곳이 두 제품을 함께 꼽았어요. 그래서 쓰임이 겹쳐요.');
// 함께 꼽은 AI가 2곳보다 적으면 겹친다고 단정하지 않고, 몇 곳인지 밝힘
assert.match(run('A', [own('W')]).body, /함께 꼽은 AI는 없어서.*근거는 약해요/);
const apart: Catalog = { ...fake, questions: { q3: Q('q3', [['A', 2, [0, 1]], ['B', 2, [2, 3]], ['C', 2, [1, 4]]]) } };
const split = (o: string) => checkPurchase(apart, cand('A'), [own(o)], null);
is(split('B'), 'use', 'weak');
assert.match(split('B').body, /함께 꼽은 AI는 없어서/);
is(split('C'), 'use', 'weak');
assert.match(split('C').body, /함께 꼽은 AI는 6곳 중 1곳이라/);
// 쓰임을 묻지 않는 질문(‘가장 좋은 선크림은?’)에만 나온 제품은 쓰임이 다르다고 하지 않음
const general: Catalog = { ...fake, questions: { ...fake.questions, 'sunscreens-ko': Q('sunscreens-ko', [['N', 4, [0, 1, 2, 3]]]) } };
is(checkPurchase(general, cand('A'), [own('N')], null), 'unsure', 'faint');
assert.equal(checkPurchase(general, cand('N'), [own('A')], null).change, 'buy');

// 이름이 거의 같으면 질문이 달라도 사라고 하지 않음
assert.ok(sameLine('닥터지 레드 블레미쉬 클리어 수딩 크림', '닥터지 레드 블레미쉬 클리어 수딩 크림 EX'));
assert.ok(sameLine('나드 약산성 버블', '부케가르니 나드 약산성 버블 클렌징폼'));
assert.ok(sameLine('비플레인 녹두 클렌징폼', '비플레인 녹두 약산성 클렌징폼'));
assert.ok(!sameLine('라운드랩 1025 독도 토너', '라운드랩 자작나무 수분 토너'));
assert.ok(!sameLine('헤라 블랙 쿠션', '클리오 킬 커버 쿠션'));
assert.ok(run('N', []).caution); // 살 근거가 적으면 사도 된다고 할 때도 알림
is(run('A', [own('custom:serum')]), 'unsure', 'unknown');
is(run('A', [own('C'), own('B')]), 'use', 'covered'); // 여러 개면 겹치는 것이 우선

// 권장 사용 기간이 지난 제품은 가진 것으로 세지 않음
const opened = (id: string, openedAt: string) => ({ ...own(id), openedAt, months: 6 });
const on = (saved: SavedItem[], today: string) => checkPurchase(fake, cand('A'), saved, null, today);
is(on([opened('B', '2026-06-23')], '2026-12-23'), 'use', 'covered'); // 마지막 날
assert.match(on([opened('B', '2026-06-23')], '2026-12-23').timing!, /12월 23일까지 쓰고, 그때/);
is(on([opened('B', '2026-06-23')], '2026-12-24'), 'buy', 'expired');
is(on([opened('A', '2026-06-23')], '2026-12-24'), 'buy', 'expired'); // 같은 제품도 마찬가지
is(on([opened('B', '2026-06-23'), own('W')], '2026-12-24'), 'use', 'weak'); // 쓸 수 있는 것이 남음
assert.equal(on([own('B')], '2026-12-24').timing, undefined);

// 목록에 없는 제품을 또 넣어도 먼저 넣은 것과 개봉일이 남음
const two = addOwned([{ ...own('custom:serum'), openedAt: '2026-12-01' }], customItem('serum'));
assert.deepEqual(two.map((s) => [s.productId, s.openedAt]), [['custom:serum:2', undefined], ['custom:serum', '2026-12-01']]);
assert.equal(addOwned(two, customItem('serum'))[0].productId, 'custom:serum:3');
// 적어 준 이름은 번호가 붙어도 남음
const named = addOwned(two, customItem('serum', 1, ' 설화수 윤조 '))[0];
assert.deepEqual([named.productId, named.name, hasName(named), hasName(two[0])], ['custom:serum:3', '설화수 윤조', true, false]);
assert.equal(addOwned([{ ...own('B'), openedAt: '2026-12-01' }], cand('B'))[0].openedAt, '2026-12-01');

// 다 쓰면 답이 바뀌고, 지난 기록과 견줘 알려 줌
const log = [{ ...cand('A'), verdict: 'use' as const, week: '2026-12-13' }];
assert.deepEqual(recheck(fake, log, [own('B')], null).map((r) => [r.changed, r.newWeek]), [[false, true]]);
assert.equal(recheck(fake, log, [], null)[0].changed, true);

// 겹침 비율: AB만 같은 질문, AC와 BC는 다름
assert.deepEqual(overlaps(fake).map((o) => [o.category, o.pairs, o.shared]), [['serum', 3, 1]]);

// 목록에 없는 제품은 공유 링크에서 빠짐
const c = catalog as Catalog;
assert.equal(decodeShare(encodeShare(null, [own('custom:serum')]), c)!.missing, 0);

assert.ok(!Buffer.from(encodeShare(null, [{ ...own(Object.keys(c.products)[0]), openedAt: '2026-12-01' }]), 'base64url').toString().includes('2026')); // 개봉일은 공유하지 않음
// 공유 링크: 60개가 넘으면 빠진 수를 알리고, 가짜 ID는 받지 않음
const code = (s: [string, number][]) => Buffer.from(JSON.stringify({ v: 1, s })).toString('base64url');
const ids = Object.keys(c.products).slice(0, 70);
assert.deepEqual([decodeShare(code(ids.map((i) => [i, 1])), c)!].map((s) => [s.items.length, s.missing]), [[60, 10]]);
assert.deepEqual([decodeShare(code([['constructor', 1]]), c)!].map((s) => [s.items.length, s.missing]), [[0, 1]]);

// 원문 파일: 질문마다 있고, 꼽은 AI와 수가 catalog와 같음
let quoted = 0;
for (const q of Object.values(c.questions)) {
  const f = JSON.parse(readFileSync(`public/quotes/${q.slug}.json`, 'utf8')) as QuoteFile;
  assert.equal(f.week, c.weekStart);
  for (const i of q.items) {
    assert.equal(i.by!.length, i.aiCount);
    assert.deepEqual(f.picks[i.productId].map((x) => x.m).sort((a, b) => a - b), i.by);
    for (const x of f.picks[i.productId]) {
      assert.ok(c.models![x.m]);
      if (x.q) assert.ok(++quoted && x.q.length <= 140 && !/https?:|\*\*|\]\(/.test(x.q), x.q);
    }
  }
}

// 실제 데이터: 종류마다 상위 제품끼리 모두 판단해도 문장이 온전함
let n = 0;
for (const cat of CATEGORY_IDS) {
  const top = topProducts(c, cat, 15);
  assert.ok(top.length > 0, cat);
  for (const x of [...top, customItem(cat)])
    for (const o of [null, customItem(cat), ...top])
      for (const profile of [null, { skin: 'dry', concern: 'water', first: 'fit' } as const]) {
        const r = checkPurchase(c, x, o ? [{ ...o, status: 'own', savedAt: '' }] : [], profile);
        assert.ok(r.title && r.body && !/undefined|NaN|‘’/.test(r.body + (r.caution ?? '')), r.body);
        if (r.evidence) assert.ok(c.questions[r.evidence.slug]);
        n++;
      }
}
for (const [a, b] of [['닥터지 레드 블레미쉬 클리어 수딩 크림', '닥터지 레드 블레미쉬 클리어 수딩 크림 EX'], ['비플레인 녹두 약산성 클렌징폼', '비플레인 녹두 클렌징폼']]) {
  const [x, o] = [a, b].map((t) => Object.values(c.products).find((p) => p.name === t));
  if (x && o) for (const [p, q] of [[x, o], [o, x]]) assert.equal(checkPurchase(c, { productId: p.id, name: p.name, category: p.category }, [{ productId: q.id, name: q.name, category: q.category, status: 'own', savedAt: '' }], null).reason, 'twin');
}
const name = topProducts(c, 'cream', 1)[0].name;
assert.equal(searchProducts(c, name)[0]?.name, name);
assert.deepEqual(searchProducts(c, '없는제품이름zzz'), []);
assert.ok(searchProducts(c, '크림').every((p) => p.category === 'cream')); // 종류를 부르면 선크림보다 크림이 먼저
// 다르게 적어도 찾음: 썬/선, 영문 브랜드, 종류를 부르는 말
assert.deepEqual(searchProducts(c, '썬크림'), searchProducts(c, '선크림'));
assert.ok(searchProducts(c, '썬크림').length > 0);
for (const [en, ko] of [['innisfree', '이니스프리'], ['Round Lab', '라운드랩'], ['Dr.G', '닥터지'], ['cosrx', '코스알엑스']]) {
  assert.ok(searchProducts(c, en).length > 0, en);
  assert.deepEqual(searchProducts(c, en), searchProducts(c, ko), en);
}
assert.ok(searchProducts(c, '닥터지 선크림').every((p) => p.category === 'sun'));
assert.ok(searchProducts(c, '립스틱').length > 1);
// 권하는 순서: 비교할 수 있는 제품이 비교할 수 없는 제품보다 앞
for (const cat of CATEGORY_IDS) {
  const item = topProducts(c, cat, 1)[0];
  const can = ownSuggestions(c, item, 8).map((o) => checkPurchase(c, item, [{ ...o, status: 'own', savedAt: '' }], null).verdict !== 'unsure');
  assert.deepEqual(can, [...can].sort((a, b) => Number(b) - Number(a)), cat);
}
for (const o of overlaps(c)) assert.ok(o.ratio >= 0 && o.ratio <= 1);
console.log(`ok: 사기 전 확인 규칙, 실제 데이터 조합 ${n}개, 원문 문장 ${quoted}개`);
