import { OG_SIZE, ogImage } from '@/lib/og';
import { answers, own } from '@/components/landing/Own';
import { weekText } from '@/lib/week';

export const alt = 'AI 답에서 있는 것부터 쓰라는 말을 센 결과';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return ogImage({
    eyebrow: '이번 주 발견',
    title: `AI 답 ${answers}편에 “있는 것부터 쓰세요”는 ${own.first.length}편`,
    sub: `“쟁여 두기 좋다”는 ${own.stock.length}편이었어요. 사기 전에, 집에 있는 것부터 확인하세요.`,
    week: weekText,
  });
}
