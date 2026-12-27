// npx tsx tests/shade-extract.test.ts — 판매글 상품명에서 호수 읽기, 톤 질문 변환, 호수 고르기
import assert from 'node:assert/strict';
import catalog from '../data/catalog.json' with { type: 'json' };
import shades from '../data/shades.json' with { type: 'json' };
import picks from '../data/tone-picks.json' with { type: 'json' };
import { colorShadesOf, shadesOf, type ShadeFile } from '../lib/shade';
import { cleanTitle, coreWords, extractShades, isListingOf } from '../lib/shade-extract';
import { fitShades, hexToLin, linToLab, toneOf } from '../lib/tone';
import { TONE_QUESTIONS, toPicks, type TonePicks } from '../lib/tone-picks';
import { targets } from '../scripts/shades';
import type { Catalog } from '../lib/types';

assert.equal(cleanTitle('<b>헤라</b> 블랙 쿠션 21N1 &amp; 리필'), '헤라 블랙 쿠션 21N1 & 리필');
assert.deepEqual(coreWords('토니모리 - 퍼펙트립스 쇼킹립'), ['토니모리', '퍼펙트립스', '쇼킹립']);
assert.ok(isListingOf('[헤라] 블랙 쿠션(리필 포함) 17C1 (15g+15g)', '헤라 블랙 쿠션'));
assert.ok(!isListingOf('[헤라] 블랙 파운데이션 17C1', '헤라 블랙 쿠션')); // 다른 제품
assert.ok(!isListingOf('클리오 킬커버 쿠션 21N', '헤라 블랙 쿠션'));

// 베이스: 실제 판매처 상품명 형식
const hera = [
  '[헤라] 블랙 쿠션(리필 포함) 13N1 (15g+15g)', '[헤라] 블랙 쿠션(리필 포함) 17C1 (15g+15g)', '<b>헤라</b> <b>블랙 쿠션</b> 본품(SPF34) 17C1 15g',
  '헤라 블랙 쿠션 본품(SPF34) 21N1 15g', '헤라 블랙쿠션 21N1 파운데이션 듀오 본품+리필', '헤라 블랙쿠션 [21N1 바닐라] 본품', '헤라 블랙 쿠션 21N1 바닐라 15g',
  '헤라 블랙 쿠션 23N1 15g', '[헤라] 블랙 쿠션 리필 23N1', '헤라 블랙 쿠션 21호 리필', '헤라 블랙 쿠션 21호',
  '헤라 블랙 쿠션 99N1 15g', '헤라 블랙 쿠션 99N1', // 호수 범위 밖
  '헤라 블랙 쿠션 25N1 한정', // 판매글 하나에만 나옴
  '클리오 킬커버 쿠션 19N', '클리오 킬커버 쿠션 19N 리필', // 다른 제품
];
assert.deepEqual(extractShades(hera, '헤라 블랙 쿠션', 'base'), [
  { code: '17C1', name: '', count: 2 },
  { code: '21호', name: '', count: 2 },
  { code: '21N1', name: '바닐라', count: 4 },
  { code: '23N1', name: '', count: 2 },
]);
assert.equal(extractShades(hera, '헤라 블랙 쿠션', 'base', 1).some((s) => s.code === '25N1'), true); // 기준을 낮추면 나옴
assert.deepEqual(extractShades(['헤라 블랙 쿠션 15g SPF34 PA++', '헤라 블랙 쿠션 15g 2개'], '헤라 블랙 쿠션', 'base'), []); // 용량과 자외선 지수는 호수가 아님

// 립: 제품 이름 뒤의 번호와 색 이름
const romand = [
  '[롬앤] 더 쥬시 래스팅 틴트 04 피그피그', '롬앤 더 쥬시 래스팅 틴트 04 피그피그 5.5g', '[롬앤] 더 쥬시 래스팅 틴트 07 체리 밤', '롬앤 더 쥬시 래스팅 틴트 #07 체리 밤',
  '[롬앤] 더 쥬시 래스팅 틴트 23종 (택1)', '롬앤 더 쥬시 래스팅 틴트 23종 택1', '롬앤 더 쥬시 래스팅 틴트 5.5g 2개 세트', '롬앤 더 쥬시 래스팅 틴트 5.5g 2개 세트 증정',
];
assert.deepEqual(extractShades(romand, '롬앤 더 쥬시 래스팅 틴트', 'lip'), [
  { code: '04', name: '피그피그', count: 2 },
  { code: '07', name: '체리 밤', count: 2 },
]);

// 찾을 대상: 이번 주 AI 2곳 이상이 꼽은 립과 베이스 제품만
const list = targets(catalog as unknown as Catalog);
assert.ok(list.length > 0 && list.every((p) => p.category === 'lip' || p.category === 'base'));
assert.ok(list.some((p) => p.name === '헤라 블랙 쿠션'));

// 내 피부에 맞는 호수: 밝기가 먼저, 그다음 톤
const skin = (hex: string) => toneOf(linToLab(hexToLin(hex)!));
const hs = shadesOf(shades as ShadeFile, '3610bcb7-5c93-4e58-aa5a-dcc7f66acc23');
assert.deepEqual(hs.map((s) => s.code), ['13N1', '17C1', '17N1', '21C1', '21N1', '23C1', '23N1']);
assert.deepEqual(colorShadesOf(shades as ShadeFile, '3610bcb7-5c93-4e58-aa5a-dcc7f66acc23'), []); // 색상값은 확인하지 못함
const light = skin('#D6AA8C'); // 밝은 편, 뉴트럴
assert.deepEqual([light.depth, light.undertone], ['light', 'neutral']);
const fit = fitShades(light, hs);
assert.deepEqual([fit[0].code, fit[0].gap, fit[0].why], ['17N1', 0, '밝기와 톤이 맞아요']);
assert.deepEqual([fit[1].code, fit[1].why], ['17C1', '밝기는 맞고 톤이 조금 달라요']);
assert.equal(fit.at(-1)!.code, '23C1');
const medium = skin('#C99A78'); // 중간, 웜
assert.equal(fitShades(medium, hs)[0].code, '21N1'); // 웜 호수가 없으면 뉴트럴이 쿨보다 먼저
assert.match(fitShades(medium, hs).find((s) => s.code === '13N1')!.why, /밝기 차이가 커요/);
assert.match(fitShades(medium, hs).find((s) => s.code === '17N1')!.why, /한 단계 밝아요/);
assert.deepEqual(fitShades(light, [{ code: '글로우', name: '' }]), []); // 밝기를 읽을 수 없으면 뺌

// GenRank 톤 질문 응답을 화면이 읽는 모양으로
const r = {
  question: { slug: 'beauty-lip-best-general-4', text: '쿨톤에 어울리는 립 제품 추천해 줘', status: 'active' },
  week_start: '2026-12-20',
  models: [],
  responses: [
    { model_id: 'a', status: 'ok', entities: [{ id: '1', slug: 'x', name: 'X 틴트' }, { id: '2', name: 'Y 립' }] },
    { model_id: 'b', status: 'ok', entities: [{ id: '1', slug: 'x', name: 'X 틴트' }] },
    { model_id: 'c', status: 'error', entities: [{ id: '2', name: 'Y 립' }] },
  ],
  entities: [],
};
assert.deepEqual(toPicks(r, 'cool'), {
  slug: 'beauty-lip-best-general-4', text: '쿨톤에 어울리는 립 제품 추천해 줘', undertone: 'cool', aiTotal: 2,
  items: [{ name: 'X 틴트', slug: 'x', aiCount: 2 }, { name: 'Y 립', slug: undefined, aiCount: 1 }],
});
assert.equal(TONE_QUESTIONS[0].slug, 'beauty-lip-best-general-4');
const real = picks as TonePicks;
assert.ok(real.week === null || /^\d{4}-\d{2}-\d{2}$/.test(real.week));
for (const q of real.questions) for (const i of q.items) assert.ok(i.name && i.aiCount >= 1 && i.aiCount <= q.aiTotal);

console.log(`shade-extract: 통과 (찾을 제품 ${list.length}개, 톤 질문 ${real.questions.length}개 받음)`);
