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
import { Others } from '@/components/landing/Others';
import { Logo } from '@/components/Logo';
import { GENRANK_SITE } from '@/lib/genrank-links';
import { lipMirror } from '@/lib/mirrors';
import { weekText } from '@/lib/week';
import { shortDate } from '@/lib/later';
import { shortQ } from '@/lib/recommend';
import { Spin3D, SpinCanvasMount } from '@/components/landing/Spin3D';

const KINDS = [['lip', '립'], ['base-makeup', '베이스'], ['eye-makeup', '아이']] as const;
const lip = lipMirror();
export const metadata = {
  title: 'AI 말대로 화장했다면? 8주 동안 꼽은 립, 베이스, 아이 입혀 보기 | 한 겹',
  description: `AI가 8주 동안 맨 먼저 꼽은 립, 베이스, 아이를 같은 얼굴에 입혀 보고 색을 견줘요.${lip ? ` ${lip.ai}가 꼽은 립은 ${lip.picks.map((p) => p.name).join(', ')}.` : ''} 내 사진으로도 해 볼 수 있어요.`,
  alternates: { canonical: '/recommendBySkin' },
};

export default function RecommendBySkin() {
  const questions = (catalog as Catalog).questions;
  const resolver = new ProductResolver();
  const runs = followed.runs.filter(({ slug }) => /^beauty-(lip|base-makeup|eye-makeup)-/.test(slug))
    .map(run => ({ ...run, question: questions[run.slug]?.text ?? run.slug, url: genrankQuestionUrl(run.slug) }));
  return (
    <main className={`${styles.studio} band-page room-coral`}>
      <header><a href="/" aria-label="한 겹 처음 화면"><Logo /></a><a className={styles.next} href="/">사기 전에 확인하기</a></header>
      <div className="band tint coral">
      <aside aria-hidden>
        {(['base', 'eye', 'lip'] as const).map((category, i) =>
          <Spin3D key={category} category={category} src={`/landing/product-${category}.webp`}
            alt="" width={90} height={120} sizes="90px" roll={(i-1)*9} />)}
      </aside>
      <SpinCanvasMount />
      <h1>화장 입혀 보기</h1>
      <p>AI 말대로 화장했다면? AI가 {followed.weeks.length}주 동안 고른 색을 같은 얼굴에 입혀 보세요.</p>
      </div>
      {createElement('skin-studio', { 'data-history': JSON.stringify({ weeks: followed.weeks, runs,
        saved: {...lips, ...cosmetics}, supported: runs.flatMap(r=>r.first.flat()).filter((name,i,list)=>list.indexOf(name)===i&&resolver.find(name)) }) },
        <p>거울을 준비하고 있어요. 사진은 기기 안에서만 처리해요.</p>)}
      <section className={styles.record} aria-labelledby="record-title">
        <h2 id="record-title">AI가 8주 동안 맨 먼저 꼽은 제품</h2>
        <p>
          {shortDate(followed.weeks[0])} 주부터 {shortDate(followed.weeks.at(-1)!)} 주까지 8번. 출처 <a href={GENRANK_SITE}>GenRank.com</a>, {weekText}.
        </p>
        {KINDS.map(([kind, label]) => (
          <details key={kind} open={kind === 'lip'}>
            <summary>{label}</summary>
            <ul>
              {runs.filter((r) => r.slug.startsWith(`beauty-${kind}-`)).map((r) => (
                <li key={r.slug + r.ai}>
                  <b>{r.ai}</b>
                  <span>{[...new Set(r.first.flatMap((f) => f[0] ?? []))].join(', ') || '확인된 제품이 없어요'}</span>
                  <small>
                    <a href={r.url} target="_blank" rel="noopener">GenRank.com ‘{shortQ(r.question)}’</a>
                  </small>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
      <Others now="/recommendBySkin" />
      <Script src="/recommendBySkin/studio.mjs" type="module" strategy="afterInteractive" />
    </main>
  );
}
