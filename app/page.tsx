import type { Metadata } from 'next';
import Landing from '@/components/landing/Landing';
import { SITE, jsonLd } from '@/lib/site';
import { categoryLabel } from '@/lib/config';
import { unitOf } from '@/lib/followed';
import { josa } from '@/lib/josa';
import { category, count, thick } from './layers/start';
import './landing.css';

const label = categoryLabel(category);
const pile = `${label} ${count}${unitOf(category)}`;
const description = `AI가 맨 먼저 꼽은 ${label}${josa(label, '을', '를')} 8주 동안 매번 샀다면 ${pile}, 얼굴에 다 바르면 ${thick}예요. 사기 전에, 집에 있는 것과 쓰임이 겹치는지 확인하세요.`;

export const metadata: Metadata = {
  title: `이 화장품, 사도 될까요? AI 말대로 8주 샀다면 얼굴에 ${thick} | 한 겹`,
  description,
  alternates: { canonical: '/' },
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          '@type': 'WebApplication',
          name: '한 겹',
          url: SITE,
          inLanguage: 'ko',
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          description,
        })}
      />
      <Landing />
    </>
  );
}
