import type { Metadata } from 'next';
import { Others } from '@/components/landing/Others';
import { Mirror } from '@/components/mirror/Mirror';

export const metadata: Metadata = {
  title: '바르는 법 배우기, 거울 보며 한 단계씩 | 한 겹',
  description: '거울 화면을 보면서 기초 케어와 화장법을 한 단계씩 따라 해요. 바를 곳과 방향을 얼굴 위에 보여 줘요. 영상은 저장하거나 보내지 않아요.',
  alternates: { canonical: '/mirror' },
};

export default function MirrorPage() {
  return (
    <Mirror>
      <Others now="/mirror" />
    </Mirror>
  );
}
