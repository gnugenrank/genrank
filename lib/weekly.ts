/** 8주 동안 나온 제품 수와, 지난주와 달라진 판정을 읽는 함수. 자료는 scripts/weekly.ts가 만듭니다. */
import raw from '@/data/weekly.json';
import type { Weekly } from './types';

export const weekly = raw as Weekly;
/** 첫 화면에서 질문을 바꾸면 발견 구역도 같은 질문으로 바뀝니다 */
export const QUESTION_EVENT = 'hangyeop:question';
const key = (s: string) => s.toLowerCase().replace(/\s+/g, '');

export const asked = (slug: string) => weekly.questions[slug];
/** 이 제품이 같은 이름으로 8주 모두 나왔는지 */
export const everyWeek = (slug: string, name: string) => !!asked(slug)?.every.some((e) => e.keys.includes(key(name)));

/** 질문 하나의 평균. 화면의 예가 특별한 것인지 함께 알립니다. */
export const average = (() => {
  const rows = Object.values(weekly.questions);
  const mean = (f: (r: (typeof rows)[number]) => number) => Math.round(rows.reduce((n, r) => n + f(r), 0) / rows.length);
  return { questions: rows.length, total: mean((r) => r.total), every: mean((r) => r.every.length) };
})();
