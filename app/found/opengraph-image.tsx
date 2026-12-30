import rawCatalog from '@/data/catalog.json';
import { OG_SIZE, ogImage } from '@/lib/og';
import { only, thing, turned } from '@/lib/only';
import type { Catalog } from '@/lib/types';
import { weekText } from '@/lib/week';

export const alt = 'AI가 하나만 고르면이라던 제품이 주마다 달라진 기록';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  const top = only.questions[0];
  return ogImage({
    eyebrow: '이번 주 발견',
    title: `AI가 “하나만 고르면”이라던 ${thing((rawCatalog as Catalog).questions[top.slug].text)}, ${turned(top)}`,
    sub: `${[...new Set(top.picks.map((p) => p.name.split(' ')[0]))].join(', ')}. 사기 전에, 집에 있는 것부터 확인하세요.`,
    week: weekText,
  });
}
