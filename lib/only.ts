/** "하나만 고르면"이라던 그 하나가 주마다 무엇이었는지. 자료는 scripts/only.ts가 만듭니다. */
import raw from '@/data/only.json';
import { shortQ } from './recommend';
import type { Only } from './types';

export const only = raw as Only;
/** 질문의 마지막 낱말. '각질 안 뜨는 촉촉한 립밤 추천해 줘' → '립밤' */
export const thing = (text: string) => shortQ(text).replace(/[?.]/g, '').trim().split(/\s+/).at(-1)!.replace(/(은|는)$/, '');
/** 'AI가 "하나만 고르면"이라던' 뒤에 붙는 말. 첫 화면과 /found가 함께 씁니다 */
export const turned = (q: Only['questions'][number]) => (q.kinds === 1 ? '8주 동안 그대로예요' : q.kinds === q.picks.length ? `${q.kinds}번 모두 달랐어요` : `8주 동안 ${q.kinds}개였어요`);
