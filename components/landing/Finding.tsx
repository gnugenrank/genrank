'use client';
/**
 * 이번 주 발견: 한 질문에 8주 동안 나온 제품 가운데 매주 나온 것은 몇 개인지. 질문을 고르면 수와 제품이 바뀝니다.
 * 위의 'AI 말대로 샀더라면'에서 질문을 바꾸면 여기도 따라 바뀝니다. 첫 모습은 서버에서도 그려 첫 HTML에 들어갑니다.
 */
import { useEffect, useState } from 'react';
import rawCatalog from '@/data/catalog.json';
import { MIN_AI, questionCategory } from '@/lib/config';
import { genrankEntityUrl, genrankQuestionUrl, GENRANK_SITE } from '@/lib/genrank-links';
import { toProduct } from '@/lib/followed';
import { shortDate } from '@/lib/later';
import { shortQ } from '@/lib/recommend';
import { percent, stay } from '@/lib/stay';
import type { Catalog } from '@/lib/types';
import { asked, average, QUESTION_EVENT, weekly } from '@/lib/weekly';
import { cutoutBackground } from './Cutout';

const catalog = rawCatalog as Catalog;

export function Finding({ start }: { start: string }) {
  const [slug, setSlug] = useState(start);
  useEffect(() => {
    const follow = (e: Event) => setSlug((e as CustomEvent<string>).detail);
    window.addEventListener(QUESTION_EVENT, follow);
    return () => window.removeEventListener(QUESTION_EVENT, follow);
  }, []);
  const { total, every } = asked(slug);
  const names = every.flatMap((e) => e.name ?? []);
  const look = cutoutBackground(questionCategory(slug));
  return (
    <section id="finding" className="l-section" aria-labelledby="finding-title">
      <h2 id="finding-title" className="l-h2">
        한 질문에 8주 동안 나온 화장품은 평균 {average.total}개, 매주 나온 건 {average.every}개예요
      </h2>
      <div className="evr">
        <div className="evr-say">
          <label>
            <span className="sr">어떤 질문</span>
            <select value={slug} onChange={(e) => setSlug(e.target.value)}>
              {Object.keys(weekly.questions).map((s) => (
                <option key={s} value={s}>
                  {shortQ(catalog.questions[s].text)}
                </option>
              ))}
            </select>
          </label>
          <p aria-live="polite">
            {total}개가 나왔고, <strong>{every.length ? `매주 나온 건 ${every.length}개뿐이에요.` : '매주 나온 건 하나도 없어요.'}</strong>
          </p>
          {names.length > 0 && (
            <ul>
              {names.map((n) => (
                <li key={n}>
                  <a href={genrankEntityUrl(toProduct(catalog, n, questionCategory(slug))?.slug)} target="_blank" rel="noopener">
                    {n}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <p className="l-example-src">
            <a href={`/q/${slug}`}>AI 답 모아 보기</a>{' '}
            <a href={genrankQuestionUrl(slug)} target="_blank" rel="noopener">
              GenRank.com 질문
            </a>
          </p>
        </div>
        {/* 하나가 제품 하나. 매주 나온 것만 또렷합니다 */}
        <div className="evr-wall" aria-hidden key={slug}>
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i < every.length ? 'on' : ''} style={look} />
          ))}
        </div>
      </div>
      <h3 className="stay-title">그래서 몇 곳이 꼽았는지를 봐요. {MIN_AI}곳 이상이 꼽은 제품끼리만 ‘겹친다’고 분명히 말해요.</h3>
      <div className="stay">
        {stay.next.map((r) => (
          <p key={r.ai}>
            <span>
              AI {r.ai}곳{r.ai === 3 && ' 이상'}
            </span>
            <b>{percent(r)}%</b>
            <small>
              다음 주에도 {r.from.toLocaleString()}번 중 {r.stayed.toLocaleString()}번 남음
            </small>
          </p>
        ))}
      </div>
      <p className="l-note">
        출처{' '}
        <a href={GENRANK_SITE} target="_blank" rel="noopener">
          GenRank.com
        </a>
        , {shortDate(weekly.weeks[0])} 주부터 {shortDate(weekly.weeks.at(-1)!)} 주까지 8번 측정, 질문 {average.questions}개. 8번 모두 잰 AI {weekly.ais}곳만 이 서비스가 직접 셌어요. 비슷한 이름은 한 제품으로 합쳐서 실제와 조금 다를 수 있어요. 매주 나온다고
        더 좋은 제품이라는 뜻은 아니에요.
      </p>
    </section>
  );
}
