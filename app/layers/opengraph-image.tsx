import { categoryLabel } from '@/lib/config';
import { unitOf } from '@/lib/followed';
import { OG_SIZE, ogImage } from '@/lib/og';
import { weekText } from '@/lib/week';
import { category, count, start, thick } from './start';

export const alt = 'AI 말대로 산 화장품을 얼굴에 한 번에 다 발랐을 때의 두께';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return ogImage({
    eyebrow: `${start.ai} 말대로 8주 동안 샀다면`,
    title: `${categoryLabel(category)} ${count}${unitOf(category)}, 얼굴에 다 바르면 ${thick}`,
    sub: '한 통을 50ml로 보고 3D 얼굴 모델의 넓이로 계산했어요. 내가 가진 것으로도 쌓아 보세요.',
    week: weekText,
  });
}
