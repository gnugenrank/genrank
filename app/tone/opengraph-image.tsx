import { OG_SIZE, ogImage } from '@/lib/og';
import { weekText } from '@/lib/week';

export const alt = '한 겹 색 겹침: 가진 색과 살 색을 내 얼굴 사진 위에 반씩 올려 견줍니다';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return ogImage({
    eyebrow: '색 겹침',
    title: '이 색, 이미 가진 색일까요?',
    sub: '가진 색과 살 색을 내 입술 위에 반씩 올려 견주고, 내 피부에 맞는 호수를 알려 줘요.',
    week: weekText,
  });
}
