// npx tsx tests/shade-extract.test.ts — 판매글 상품명에서 호수 읽기, 톤 질문 변환, 호수 고르기
import assert from 'node:assert/strict';
import catalog from '../data/catalog.json' with { type: 'json' };
import shades from '../data/shades.json' with { type: 'json' };
import picks from '../data/tone-picks.json' with { type: 'json' };
import { colorShadesOf, shadesOf, type ShadeFile } from '../lib/shade';
import { cleanTitle, coreWords, extractShades, isListingOf } from '../lib/shade-extract';
import { anchorFromShade, fitShades, hexToLin, hoOfIta, linToLab, nearestHo, skinShade, toneOf } from '../lib/tone';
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
// 넣어 둔 제품들: 호수 이름에서 밝기와 톤이 읽히는지
const all = shades as ShadeFile;
const fitOf = (id: string, ho: number, u: 'cool' | 'neutral' | 'warm') => fitShades({ ho, undertone: u }, shadesOf(all, id)).map((f) => f.code);
assert.deepEqual(fitOf('66953c4f-27ea-4840-86eb-4acfa3728a90', 21, 'cool').slice(0, 2), ['21C1', '21N1']); // 헤라 리플렉션. 00N1은 눈금 밖이라 빠짐
assert.ok(!fitOf('66953c4f-27ea-4840-86eb-4acfa3728a90', 21, 'cool').includes('00N1'));
assert.deepEqual(fitOf('41bc3f51-4242-4ab4-aa8b-32caaf76f3f6', 17, 'warm').slice(0, 2), ['17W', '17N']); // 라네즈 네오 쿠션 더 글로우
assert.deepEqual(fitOf('bb607fe1-bfa9-4a8c-89ae-e0a2fc6b2281', 23, 'neutral')[0], '23호'); // 달바
assert.deepEqual(fitOf('e0df2fb4-9fad-460a-8397-17d8abc3e23d', 22, 'neutral').slice(0, 3), ['페탈', '아이보리', '베이지']); // 에스쁘아: 색 이름 + 브랜드가 추천한 호수
assert.ok(!fitOf('e0df2fb4-9fad-460a-8397-17d8abc3e23d', 22, 'neutral').includes('바닐라')); // 추천 호수가 둘이라 읽지 않음
assert.deepEqual(fitOf('0b94072f-ee65-4dfd-b241-a8ac1faf5f2a', 21, 'neutral'), []); // 정샘물: 색 이름에 호수가 없음

// 평소 쓰는 호수를 알려 주면 그것이 기준
const fit21 = fitShades({ ho: 21, undertone: 'neutral' }, hs);
assert.deepEqual([fit21[0].code, fit21[0].gap, fit21[0].why], ['21N1', 0, '호수와 톤이 맞아요']);
assert.deepEqual([fit21[1].code, fit21[1].why], ['21C1', '호수는 맞고 톤이 조금 달라요']);
assert.match(fit21.find((s) => s.code === '23N1')!.why, /^한 호수 어두워요$/);
assert.match(fit21.find((s) => s.code === '17C1')!.why, /두 호수 넘게 밝아요/);
assert.equal(fitShades({ ho: 21, undertone: 'cool' }, hs)[0].code, '21C1');
assert.equal(fitShades({ ho: 23, undertone: 'warm' }, hs)[0].code, '23N1'); // 웜 호수가 없으면 뉴트럴이 쿨보다 먼저
assert.equal(fitShades({ ho: 19, undertone: 'neutral' }, hs)[0].why, '한 호수 밝아요'); // 19호가 없으면 옆 호수
assert.deepEqual(fitShades({ ho: 21, undertone: 'neutral' }, [{ code: '글로우', name: '' }]), []); // 호수를 읽을 수 없으면 뺌

// 내 피부를 호수 눈금 위에 놓기
assert.deepEqual([62, 55, 48, 41, 28, 10, -5, 90, -40].map(hoOfIta), [13, 17, 19, 21, 23, 25, 27, 13, 27]);
assert.deepEqual([18.2, 20, 21.4, 30].map(nearestHo), [19, 19, 21, 27]);
const light = skin('#D6AA8C'); // ITA 47
assert.equal(nearestHo(light.hoValue), 19);
assert.deepEqual(skinShade(light, true), { ho: light.hoValue, undertone: 'neutral', basis: 'paper', text: '19호 안팎' }); // 흰 종이로 쟀으면 호수 하나
assert.deepEqual(skinShade(light, false), { ho: light.hoValue, undertone: 'neutral', basis: 'rough', text: '17~21호 (어림값)' }); // 없으면 앞뒤 한 호수
const anchored = skinShade(light, true, { ho: 21 });
assert.deepEqual([anchored.ho, anchored.basis, anchored.text, anchored.note], [21, 'anchor', '평소 쓰는 21호 기준', undefined]);
assert.match(skinShade(light, true, { ho: 25 }).note!, /19호 안팎.*어둡게/); // 사진과 두 호수 넘게 다르면 알림
assert.equal(skinShade(light, false, { ho: 25 }).note, undefined); // 흰 종이 없이 잰 값으로는 따지지 않음
assert.equal(skinShade(light, false, { undertone: 'cool' }).undertone, 'cool'); // 톤도 직접 알려 주면 그것을 씀
// 평소 호수가 밝거나 어둡게 느껴지면 한 호수 옮김
assert.deepEqual([skinShade(light, false, { ho: 21, feel: 'bright' }).ho, skinShade(light, false, { ho: 21, feel: 'bright' }).text], [23, '평소 쓰는 21호가 밝아서 23호 쪽']);
assert.deepEqual([skinShade(light, false, { ho: 21, feel: 'dark' }).ho, skinShade(light, false, { ho: 21, feel: 'dark' }).text], [19, '평소 쓰는 21호가 어두워서 19호 쪽']);
assert.equal(skinShade(light, false, { ho: 27, feel: 'bright' }).ho, 27); // 눈금 끝을 넘지 않음
assert.equal(fitShades(skinShade(light, false, { ho: 21, feel: 'bright' }), hs)[0].code, '23N1');
// 지금 쓰는 제품의 호수 이름에서 기준 읽기
assert.deepEqual(anchorFromShade('21N1'), { ho: 21, undertone: 'neutral' });
assert.deepEqual(anchorFromShade('17C1'), { ho: 17, undertone: 'cool' });
assert.deepEqual(anchorFromShade('23호'), { ho: 23, undertone: undefined });
assert.equal(anchorFromShade('글로우'), null);
assert.equal(fitShades(skinShade(light, true), hs)[0].code, '21N1'); // 19.3호: 17호와 21호 사이에서 더 가까운 쪽
assert.equal(skin('#F6E0D0').hoValue, 13);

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
