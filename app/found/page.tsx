/** 이번 주 발견과 답하는 방법. 첫 화면을 짧게 두려고, 원문과 표와 세는 법을 여기에 모았습니다. */
import type { Metadata } from 'next';
import rawCatalog from '@/data/catalog.json';
import { Logo } from '@/components/Logo';
import { Changed } from '@/components/landing/Changed';
import { Finding } from '@/components/landing/Finding';
import { Only } from '@/components/landing/Only';
import { answers, Own, own } from '@/components/landing/Own';
import { Evidence, QuoteList } from '@/components/Quotes';
import { headline } from '@/lib/followed';
import { genrankQuestionUrl, GENRANK_SITE } from '@/lib/genrank-links';
import { checkSamples } from '@/lib/landing';
import { only, thing, turned } from '@/lib/only';
import type { Catalog } from '@/lib/types';
import { average } from '@/lib/weekly';
import { weekText } from '@/lib/week';
import '../landing.css';

const catalog = rawCatalog as Catalog;
const top = only.questions[0];

export const metadata: Metadata = {
  title: `AI 답 ${answers}편에 “있는 것부터 쓰세요”는 ${own.first.length}편 | 한 겹`,
  description: `AI가 “하나만 고르면”이라던 ${thing(catalog.questions[top.slug].text)}, ${turned(top)}. ${only.ai}는 답 ${only.answers}편 가운데 ${only.said}편에서 “하나만 고르면”이라고 했어요. 한 질문에 8주 동안 나온 화장품은 평균 ${average.total}개, 매주 나온 건 ${average.every}개예요. 원문과 세는 법까지 볼 수 있어요.`,
  alternates: { canonical: '/found' },
};

export default function Found() {
  const examples = checkSamples();
  return (
    <div className="landing band-page room-butter">
      <header className="l-nav">
        <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        <nav aria-label="이 페이지">
          <a href="#own">있는 것부터</a>
          <a href="#only">하나만 고르면</a>
          <a href="#changed">달라진 답</a>
          <a href="#finding">매주 나온 제품</a>
          <a href="#answers">답하는 방법</a>
        </nav>
        <a className="l-cta small" href="/#check">
          사기 전에 확인하기
        </a>
      </header>
      <main className="found">
        <h1>이번 주 발견</h1>
        <Own />
        <Only />
        <Changed />
        <Finding start={headline(catalog).start.slug} />

        {/* 실제 데이터로 나온 세 가지 답. 모두 접어 둡니다. */}
        <section id="answers" className="l-section" aria-labelledby="answers-title">
          <h2 id="answers-title" className="l-h2">
            셋 중 하나로 답해요
          </h2>
          <p className="l-lead">
            근거가 모자라면 억지로 고르지 않고 비교할 수 없다고 말해요. 성분과 사용감은 비교하지 않아요.
          </p>
          <div className="l-answers">
            {examples.map((x) => (
              <details key={x.item.productId + x.own.productId} className={`l-example ${x.result.verdict}`} name="answers">
                <summary>
                  <span className="l-example-title">{x.result.title}</span>
                  <span>
                    가진 것 <strong>{x.own.name}</strong>, 살 것 <strong>{x.item.name}</strong>
                  </span>
                </summary>
                <div className="l-example-body">
                  <div>
                    <p>{x.result.body}</p>
                    {x.result.evidence && (
                      <div className="l-example-counts">
                        <Evidence item={x.item.name} result={x.result} />
                      </div>
                    )}
                  </div>
                  <div>
                    <QuoteList file={x.quotes} items={x.quoted} folded={false} />
                    {x.result.evidence && (
                      <p className="l-example-src">
                        <a href={`/q/${x.result.evidence.slug}`}>AI 답 모아 보기</a>{' '}
                        <a href={genrankQuestionUrl(x.result.evidence.slug)} target="_blank" rel="noopener">
                          GenRank.com 질문
                        </a>
                      </p>
                    )}
                  </div>
                </div>
              </details>
            ))}
          </div>
          <p className="l-note">
            {weekText}, 출처{' '}
            <a href={GENRANK_SITE} target="_blank" rel="noopener">
              GenRank.com
            </a>
            . 이 서비스가 직접 계산한 실제 답이에요.
          </p>
        </section>
      </main>
      <footer className="l-foot">
        <p>
          <a href="/">처음 화면으로</a>
        </p>
      </footer>
    </div>
  );
}
