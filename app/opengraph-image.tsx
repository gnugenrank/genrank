import { OG_SIZE, ogImage } from '@/lib/og';
import { categoryLabel } from '@/lib/config';
import { findRun, follow, unitOf } from '@/lib/followed';
import { category, start, thick } from './layers/start';
import { weekText } from '@/components/Report';

export const alt = '한 겹: 화장품을 사기 전에 가진 것과 겹치는지 확인하는 화장대';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  const { bought } = follow(findRun(start.slug, start.ai)!);
  return ogImage({
    eyebrow: '이 화장품, 사도 될까요?',
    title: `AI 말대로 8주 동안 샀다면 얼굴에 ${thick}`,
    sub: `${start.ai}가 맨 먼저 꼽은 ${categoryLabel(category)} ${bought.length}${unitOf(category)}: ${bought.map((b) => b.name.split(' ')[0]).join(', ')}. 사기 전에, 집에 있는 것부터 확인하세요.`,
    week: weekText,
  });
}
