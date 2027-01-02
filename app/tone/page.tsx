import type { Metadata } from 'next';
import rawCatalog from '@/data/catalog.json';
import rawShades from '@/data/shades.json';
import rawPicks from '@/data/tone-picks.json';
import { Others } from '@/components/landing/Others';
import { Logo } from '@/components/Logo';
import ToneLab, { type ShadeProduct } from '@/components/tone/ToneLab';
import { ALL_QUESTION_SLUGS, categoryLabel, questionCategory } from '@/lib/config';
import { genrankEntityUrl, genrankQuestionUrl } from '@/lib/genrank-links';
import { SAME_BELOW, hasShades, shadesOf, type ShadeFile } from '@/lib/shade';
import type { Catalog } from '@/lib/types';
import { MIN_AI } from '@/lib/config';
import type { TonePicks } from '@/lib/tone-picks';
import { weekText } from '@/lib/week';
import { COLOR_NOTE, pickedProducts, withSavedColors, type SavedColors } from '@/lib/tone-colors';
import { ProductResolver } from '../recommendBySkin/_lip/sources';
import followed from '@/data/followed.json';
import savedBase from '../recommendBySkin/_lip/cosmetics.json';
import savedLip from '../recommendBySkin/_lip/last-good.json';
import '../landing.css';
import './tone.css';

const catalog = rawCatalog as unknown as Catalog;
const shades = rawShades as ShadeFile;
const picks = rawPicks as TonePicks;

export const metadata: Metadata = {
  title: '내 피부 호수 재기, 이미 가진 색인지 비교 | 한 겹',
  description: '립과 베이스 제품을 사기 전에, 가진 색과 살 색을 내 얼굴 사진 위에 반씩 올려 견줘요. 사진은 기기 안에서만 다루고, 조명 색은 자동으로 빼요.',
  alternates: { canonical: '/tone' },
};

/** 호수 이름을 확인한 제품 */
const named: ShadeProduct[] = Object.keys(shades.products).flatMap((id) => {
  const p = catalog.products[id];
  const list = shadesOf(shades, id);
  const e = shades.products[id];
  return p && hasShades(p.category) && list.length ? [{ id, name: p.name, category: p.category as 'lip' | 'base', shades: list, source: e.source, url: e.url, auto: !!e.auto }] : [];
});
/** 거기에 /recommendBySkin이 브랜드 페이지에서 받아 둔 호수별 색을 더합니다 */
const idByName = Object.fromEntries(Object.entries(catalog.products).map(([id, p]) => [p.name, id]));
/** 지난 주들에 AI가 맨 먼저 꼽은 립·베이스 가운데 /recommendBySkin이 색을 받아 올 수 있는 제품 */
const resolver = new ProductResolver();
const picked = pickedProducts((followed as { runs: { slug: string; first: string[][] }[] }).runs, (n) => !!resolver.find(n), (n) => idByName[n]);
const byName = {
  ...Object.fromEntries(picked.map((p) => [p.name, { id: p.id, category: p.category }])),
  ...Object.fromEntries(Object.entries(catalog.products).map(([id, p]) => [p.name, { id, category: p.category }])),
};
const products: ShadeProduct[] = withSavedColors(named, { ...(savedBase as SavedColors), ...(savedLip as SavedColors) }, byName);
/** 저장해 둔 색이 없어, 화면이 열린 뒤 브랜드 페이지에서 받아 올 제품 */
const live = picked.filter((p) => !products.find((x) => x.id === p.id)?.shades.some((x) => x.hex));
const colorCount = products.flatMap((p) => p.shades).filter((x) => x.hex).length;

/** 이번 주 립과 베이스 질문에서 AI 2곳 이상이 꼽은 제품 */
const questions = [...new Set(ALL_QUESTION_SLUGS)]
  .filter((slug) => slug in catalog.questions && hasShades(questionCategory(slug)))
  .map((slug) => {
    const q = catalog.questions[slug];
    return { slug, text: q.text, category: questionCategory(slug), items: q.items.filter((i) => i.aiCount >= 2 && catalog.products[i.productId]).slice(0, 5) };
  });

export default function TonePage() {
  return (
    <div className="landing band-page room-lilac">
      <header className="l-nav">
        <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        <a className="l-cta small" href="/">
          사기 전에 확인하기
        </a>
      </header>
      <main className="tone-main">
        <div className="band tint lilac">
        <h1>내 피부 호수 재기</h1>
        <p className="tone-lead">
          사진으로 내 피부에 맞는 호수를 찾고, 살 색이 이미 가진 색인지 견줘요. 사진은 저장하거나 보내지 않아요.
        </p>
        </div>

        <ToneLab products={products} live={live} />

        <details className="tone-more">
        <summary>이렇게 재요</summary>
        <ol className="tone-how">
          <li>가진 색과 살 색을 내 얼굴 사진 위에 반씩 올려, 바르면 구분이 되는 색인지 봐요. 쓰임이 같아도 색이 다르면 또 사게 되니까요.</li>
          <li>사진에서 볼과 이마, 입술의 색을 재요. 번들거리는 곳과 그림자는 빼고 가운데 값만 써요.</li>
          <li>조명 색은 사진에서 얼굴 밖의 가장 밝은 곳(흰 벽, 흰 옷 등)을 기준으로 자동으로 빼요. 준비물은 없어요.</li>
          <li>흰 종이가 있으면 함께 찍고 눌러 주세요. 그 종이를 기준으로 조명의 색과 밝기를 모두 빼서 더 정확해져요.</li>
          <li>두 색을 내 입술이나 피부색 위에 올린 색으로 견줘요. 틴트처럼 비치는 제품은 바탕색이 섞여 견본보다 더 비슷해져요.</li>
          <li>색 차이(CIEDE2000)가 {SAME_BELOW}보다 작으면 거의 같은 색으로 보고 ‘있는 것부터 쓰기’라고 답해요.</li>
        </ol>
        <p className="tone-note">
          한계: 얼마나 비치는지와 색 차이의 기준은 이 서비스가 정한 참고값이에요. 화면 색 기준이라 실제 발색과 다를 수 있고, 피부 밝기와 호수는 브랜드마다 달라
          범위로만 알려요. 너무 어둡거나 한쪽만 밝은 사진은 다시 찍으라고 안내해요. 호수는 출처를 확인한 {products.length}개 제품만 넣었고, 그 가운데 색까지 있는 호수는 {colorCount}개예요. {COLOR_NOTE} 색상값이 없는 제품은 색을
          직접 고르거나 사진에서 집어요. 성분과 사용감은 견주지 않아요.
        </p>
        </details>
        <details className="tone-more">
        <summary>데이터를 가져오는 곳</summary>
        <ul className="tone-how">
          <li>어떤 제품을 볼지: GenRank.com에서 이번 주 AI 2곳 이상이 꼽은 립과 베이스 제품.</li>
          <li>톤에 어울리는 제품: GenRank.com의 톤 질문에서 AI가 꼽은 제품. 지금은 쿨톤 립 질문 하나가 있어요.</li>
          <li>호수 이름: GenRank에는 없어서, 판매처의 옵션 목록과 판매글 상품명에서 읽어요. 출처와 확인한 날을 함께 적어요.</li>
          <li>호수의 밝기와 톤: 브랜드가 호수 이름에 적은 것(21N, 쿨 로즈)을 읽어요. 없으면 색상값으로 어림해요.</li>
          <li>내 피부의 밝기와 톤: 이 기기에서 사진으로 재요.</li>
        </ul>
        </details>

        <Others now="/tone" />

        {picks.questions.map((q) => (
          <div key={q.slug}>
            <h2>‘{q.text}’에서 AI가 꼽은 제품</h2>
            <ul className="tone-list">
              {q.items.filter((i) => i.aiCount >= MIN_AI).map((i) => (
                <li key={i.name}>
                  <p>
                    <a href={genrankEntityUrl(i.slug)} target="_blank" rel="noopener">{i.name}</a>
                  </p>
                  <small>AI {q.aiTotal}곳 중 {i.aiCount}곳</small>
                </li>
              ))}
            </ul>
            <p className="tone-note" style={{ marginTop: 'var(--s3)' }}>
              같은 질문의 답이면 쓰임이 겹친다고 보는 것처럼, 톤을 묻는 질문에서 AI 여럿이 꼽은 제품은 그 톤에 어울린다고 봐요. 여기에 없다고 다른 톤이라는 뜻은 아니에요.{' '}
              <a href={genrankQuestionUrl(q.slug)} target="_blank" rel="noopener">GenRank.com 질문</a>
            </p>
          </div>
        ))}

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
