/** 이번 주 발견의 첫째: AI 답에 "집에 있는 것부터 쓰라"는 말이 있는지 센 결과. 가장 가까운 말과 반대쪽 말의 원문을 모두 보여 줍니다. */
import rawCatalog from '@/data/catalog.json';
import rawOwn from '@/data/own.json';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { shortDate } from '@/lib/later';
import { shortQ } from '@/lib/recommend';
import type { Catalog, Own as OwnData, OwnQuote } from '@/lib/types';

const catalog = rawCatalog as Catalog;
export const own = rawOwn as OwnData;
export const answers = own.answers.toLocaleString('en-US');

const List = ({ items }: { items: OwnQuote[] }) => (
  <ul className="own-list">
    {items.map((x) => (
      <li key={x.week + x.slug + x.ai}>
        <q>{x.q}</q>
        <small>
          {x.ai}, {shortDate(x.week)} 주,{' '}
          <a href={genrankQuestionUrl(x.slug)} target="_blank" rel="noopener">
            {shortQ(catalog.questions[x.slug]?.text ?? 'GenRank.com 질문')}
          </a>
        </small>
      </li>
    ))}
  </ul>
);

export function Own() {
  return (
    <section id="own" className="l-section" aria-labelledby="own-title">
      <div className="band tint butter">
        <h2 id="own-title" className="l-h2">
          AI 답 {answers}편에 “있는{'\u00a0'}것부터{'\u00a0'}쓰세요”는 {own.first.length}편
        </h2>
        <p className="l-lead">
          화장품 질문 {own.questions}개를 8주 동안 물은 답이에요. “쟁여 두기 좋다”는 답은 <b>{own.stock.length}편</b> 있었어요. 추천해 달라고 물었으니 AI는 살 것만 말해요. 그래서 한 겹이 집에 있는 것을 먼저 물어요.
        </p>
      </div>
      <h3 className="own-sub">가장 가까운 답 {own.near.length}편</h3>
      <List items={own.near} />
      <details className="own-more">
        <summary>“쟁여 두기 좋다”는 답 {own.stock.length}편 보기</summary>
        <List items={own.stock} />
      </details>
      <p className="l-note">
        ‘이미 쓰는’, ‘쓰던’, ‘다 쓰고’, ‘살 필요’ 같은 말이 든 문장을 모두 뽑아 읽고 셌어요. 더 맞는 제품을 추천하려고 지금 쓰는 제품을 알려 달라는 답은 {own.asks}편 있었어요. 집에 무엇이 있는지 알려 주고 물으면 답이 다를 수 있어요. {shortDate(own.weeks[0])}~{shortDate(own.weeks.at(-1)!)} 주 측정, 출처 GenRank.com.
      </p>
    </section>
  );
}
