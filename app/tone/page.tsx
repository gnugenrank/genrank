import type { Metadata } from 'next';
import rawCatalog from '@/data/catalog.json';
import rawShades from '@/data/shades.json';
import { Logo } from '@/components/Logo';
import ToneLab, { type ShadeProduct } from '@/components/tone/ToneLab';
import { ALL_QUESTION_SLUGS, categoryLabel, questionCategory } from '@/lib/config';
import { genrankEntityUrl, genrankQuestionUrl } from '@/lib/genrank-links';
import { SAME_BELOW, hasShades, shadesOf, type ShadeFile } from '@/lib/shade';
import type { Catalog } from '@/lib/types';
import { weekText } from '@/lib/week';
import '../landing.css';
import './tone.css';

const catalog = rawCatalog as unknown as Catalog;
const shades = rawShades as ShadeFile;

export const metadata: Metadata = {
  title: '이 색, 이미 가진 색일까요? 내 얼굴에서 반반 비교 | 한 겹',
  description: '립과 베이스 제품을 사기 전에, 가진 색과 살 색을 내 얼굴 사진 위에 반씩 올려 견줘요. 사진은 기기 안에서만 다루고, 조명 색은 자동으로 빼요.',
  alternates: { canonical: '/tone' },
};

/** 색상값을 확인한 립과 베이스 제품 */
const products: ShadeProduct[] = Object.keys(shades.products).flatMap((id) => {
  const p = catalog.products[id];
  const list = shadesOf(shades, id);
  return p && hasShades(p.category) && list.length ? [{ id, name: p.name, category: p.category as 'lip' | 'base', shades: list }] : [];
});

/** 이번 주 립과 베이스 질문에서 AI 2곳 이상이 꼽은 제품 */
const questions = [...new Set(ALL_QUESTION_SLUGS)]
  .filter((slug) => slug in catalog.questions && hasShades(questionCategory(slug)))
  .map((slug) => {
    const q = catalog.questions[slug];
    return { slug, text: q.text, category: questionCategory(slug), items: q.items.filter((i) => i.aiCount >= 2 && catalog.products[i.productId]).slice(0, 5) };
  });

export default function TonePage() {
  return (
    <div className="landing">
      <header className="l-nav">
        <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        <a className="l-cta small" href="/vanity">
          쓰임이 겹치는지 확인하기
        </a>
      </header>
      <main className="tone-main">
        <h1>이 색, 이미 가진 색일까요?</h1>
        <p className="tone-lead">
          립과 베이스는 쓰임이 같아도 색이 다르면 또 사게 돼요. 가진 색과 살 색을 내 얼굴 사진 위에 반씩 올려, 바르면 구분이 되는 색인지 확인해요. 사진은 이
          기기 안에서만 다루고 저장하거나 보내지 않아요.
        </p>

        <ToneLab products={products} />

        <h2>이렇게 재요</h2>
        <ol className="tone-how">
          <li>사진에서 볼과 이마, 입술의 색을 재요. 번들거리는 곳과 그림자는 빼고 가운데 값만 써요.</li>
          <li>조명 색은 사진에서 얼굴 밖의 가장 밝은 곳(흰 벽, 흰 옷 등)을 기준으로 자동으로 빼요. 준비물은 없어요.</li>
          <li>흰 종이가 있으면 함께 찍고 눌러 주세요. 그 종이를 기준으로 조명의 색과 밝기를 모두 빼서 더 정확해져요.</li>
          <li>두 색을 내 입술이나 피부색 위에 올린 색으로 견줘요. 틴트처럼 비치는 제품은 바탕색이 섞여 견본보다 더 비슷해져요.</li>
          <li>색 차이(CIEDE2000)가 {SAME_BELOW}보다 작으면 거의 같은 색으로 보고 ‘있는 것부터 쓰기’라고 답해요.</li>
        </ol>
        <p className="tone-note">
          한계: 얼마나 비치는지와 색 차이의 기준은 이 서비스가 정한 참고값이에요. 화면 색 기준이라 실제 발색과 다를 수 있고, 피부 밝기와 호수는 브랜드마다 달라
          범위로만 알려요. 너무 어둡거나 한쪽만 밝은 사진은 다시 찍으라고 안내해요. 제품별 색상값은 출처를 확인한 {products.length}개 제품만 넣었고, 없는 제품은 색을
          직접 고르거나 사진에서 집어요. 성분과 사용감은 견주지 않아요.
        </p>

        <h2>이번 주 AI가 꼽은 립과 베이스</h2>
        <ul className="tone-list">
          {questions.map((q) => (
            <li key={q.slug}>
              <p>
                <a href={`/q/${q.slug}`}>{q.text}</a>
              </p>
              <small>
                {categoryLabel(q.category)} ·{' '}
                {q.items.length
                  ? q.items.map((i, n) => (
                      <span key={i.productId}>
                        {n > 0 && ', '}
                        <a href={genrankEntityUrl(catalog.products[i.productId].slug)} target="_blank" rel="noopener">
                          {catalog.products[i.productId].name}
                        </a>{' '}
                        (AI {i.aiTotal}곳 중 {i.aiCount}곳)
                      </span>
                    ))
                  : 'AI 2곳 이상이 꼽은 제품이 없어요'}
                {' · '}
                <a href={genrankQuestionUrl(q.slug)} target="_blank" rel="noopener">
                  GenRank.com 질문
                </a>
              </small>
            </li>
          ))}
        </ul>
        <p className="tone-note" style={{ marginTop: 'var(--s3)' }}>
          출처: GenRank.com, {weekText}. 두 제품의 쓰임이 겹치는지는 <a href="/vanity">사기 전 확인</a>에서 AI 답으로 판단하고, 이 화면은 색만 견줘요. GenRank의 공식
          추천이 아니에요.
        </p>
      </main>
    </div>
  );
}
