/** 지난주와 답이 달라진 실제 제품 짝. 다시 올 이유를 첫 HTML에서 바로 보여 줍니다. 자료는 data/weekly.json (scripts/weekly.ts) */
import rawCatalog from '@/data/catalog.json';
import { genrankEntityUrl, genrankQuestionUrl } from '@/lib/genrank-links';
import { shortDate } from '@/lib/later';
import { shortQ } from '@/lib/recommend';
import type { Catalog } from '@/lib/types';
import { weekly } from '@/lib/weekly';

const catalog = rawCatalog as Catalog;

export function Changed() {
  // 바뀐 짝이 없는 주에는 구역을 통째로 뺍니다
  if (!weekly.changes.length) return null;
  const [before, after] = weekly.weeks.slice(-2).map(shortDate);
  return (
    <section id="changed" className="l-section" aria-labelledby="changed-title">
      <h2 id="changed-title" className="l-h2">
        지난주와 답이 달라졌어요
      </h2>
      <p className="l-lead">AI 답은 매주 새로 재요. 사는 걸 미뤄 두면, 다시 볼 날에 그 주의 답을 맨 위에 보여 드려요.</p>
      <ul className="chg" tabIndex={0} aria-label="답이 달라진 제품">
        {weekly.changes.map((c) => (
          <li key={c.itemId + c.ownId} className={c.after.verdict}>
            <p className="chg-pair">
              <span>가진 것</span> <a href={genrankEntityUrl(catalog.products[c.ownId].slug)} target="_blank" rel="noopener">{catalog.products[c.ownId].name}</a>
              <br />
              <span>살 것</span> <a href={genrankEntityUrl(catalog.products[c.itemId].slug)} target="_blank" rel="noopener"><strong>{catalog.products[c.itemId].name}</strong></a>
            </p>
            <p className="chg-turn">
              <span>
                <small>{before} 주</small>
                <s>{c.before.title}</s>
              </span>
              <span className={c.after.verdict}>
                <small>{after} 주</small>
                <b>{c.after.title}</b>
              </span>
            </p>
            <p className="chg-why">
              ‘{shortQ(catalog.questions[c.slug].text)}’에서 꼽은 AI: <span>가진 것 {c.before.own} → {c.after.own}곳</span>, <span>살 것 {c.before.item} → {c.after.item}곳</span>.
              {c.after.weak && ' 두 제품을 함께 꼽은 AI가 2곳이 안 돼 근거는 약해요.'}
            </p>
            <p className="chg-links">
              {/* 위의 제품 이름은 GenRank.com 제품 페이지로 이어집니다 */}
              <a href={`/#check=${encodeURIComponent(c.itemId)}`}>이 제품 확인하기</a>
              <a href={genrankQuestionUrl(c.slug)} target="_blank" rel="noopener">
                GenRank.com 질문
              </a>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
