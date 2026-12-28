import { lipMirror } from '@/lib/mirrors';
import { OG_SIZE, ogImage } from '@/lib/og';
import { weekText } from '@/lib/week';

export const alt = 'AI가 8주 동안 꼽은 립, 베이스, 아이를 얼굴에 입혀 보기';
export const size = OG_SIZE;
export const contentType = 'image/png';

const lip = lipMirror();
export default function Image() {
  return ogImage({
    eyebrow: lip ? `${lip.ai} 말대로 8주 동안 화장했다면` : 'AI 말대로 8주 동안 화장했다면',
    title: lip ? `립 ${lip.picks.length}개, 색은 ${lip.colors}가지` : '같은 얼굴에 입혀 보세요',
    sub: 'AI가 맨 먼저 꼽은 립, 베이스, 아이를 같은 얼굴에 입혀 보고 견줘요. 내 사진으로도 할 수 있어요.',
    week: weekText,
  });
}
