import Script from 'next/script';
import { createElement } from 'react';
import catalog from '@/data/catalog.json';
import followed from '@/data/followed.json';
import lips from './_lip/last-good.json';
import cosmetics from './_lip/cosmetics.json';
import { ProductResolver } from './_lip/sources';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import type { Catalog } from '@/lib/types';
import styles from './studio.module.css';
import { Spin3D, SpinCanvasMount } from '@/components/landing/Spin3D';

export const metadata = {
  title: 'AI 말대로 화장했다면? | 한 겹',
  description: '내 얼굴에 8주간의 AI 추천을 입혀 보고, 피부색에 맞춘 메이크업을 비교하세요.',
};

export default function RecommendBySkin() {
  const questions = (catalog as Catalog).questions;
  const resolver = new ProductResolver();
  const runs = followed.runs.filter(({ slug }) => /^beauty-(lip|base-makeup|eye-makeup)-/.test(slug))
    .map(run => ({ ...run, question: questions[run.slug]?.text ?? run.slug, url: genrankQuestionUrl(run.slug) }));
  return (
    <main className={styles.studio}>
      <header><a href="/">한 겹</a><span>메이크업 미리보기</span></header>
      <aside aria-hidden>
        {(['base', 'eye', 'lip'] as const).map((category, i) =>
          <Spin3D key={category} category={category} src={`/landing/product-${category}.webp`}
            alt="" width={90} height={120} sizes="90px" roll={(i-1)*9} />)}
      </aside>
      <SpinCanvasMount />
      <h1>AI 말대로 화장했다면?</h1>
      <p>지난 {followed.weeks.length}주 동안 AI가 고른 화장품을 같은 얼굴에 입혀 보세요. 좌우로 밀면 두 추천을 비교할 수 있어요.</p>
      {createElement('skin-studio', { 'data-history': JSON.stringify({ weeks: followed.weeks, runs,
        saved: {...lips, ...cosmetics}, supported: runs.flatMap(r=>r.first.flat()).filter((name,i,list)=>list.indexOf(name)===i&&resolver.find(name)) }) },
        <p>거울을 준비하고 있어요. 사진은 기기 안에서만 처리해요.</p>)}
      <Script src="/recommendBySkin/studio.mjs" type="module" strategy="afterInteractive" />
    </main>
  );
}
