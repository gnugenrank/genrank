/**
 * 첫 화면(/). 무엇을 하는 서비스인지, 어떻게 쓰는지, 이번 주 데이터에서 무엇을 찾았는지를 보여 주고 /vanity로 보냅니다.
 * 글과 데이터는 모두 서버에서 그려 첫 HTML에 들어갑니다. 움직임은 ./Motion.tsx, landing.css에 있습니다.
 */
import { CATEGORIES, CONCERN_LABEL, SKIN_LABEL } from '@/lib/config';
import { genrankQuestionUrl, GENRANK_SITE } from '@/lib/genrank-links';
import { Logo } from '@/components/Logo';
import { SAMPLE_PROFILE, checkSamples, demoSaved, questionCount, totalProducts, totalQuestions } from '@/lib/landing';
import { weekText } from '@/lib/week';
import { followed, headline } from '@/lib/followed';
import { shortDate } from '@/lib/later';
import { lipMirror } from '@/lib/mirrors';
import { category, count, start } from '@/app/layers/start';
import type { Catalog } from '@/lib/types';
import rawCatalog from '@/data/catalog.json';
import { VanityVisual, LandingMotion } from './Motion';
import { Changed } from './Changed';
import { Finding } from './Finding';
import { Followed } from './Followed';
import { Mirrors } from './Mirrors';
import { FaceLinks } from '../face/FaceLinks';
import { Spin3D, SpinCanvasMount } from './Spin3D';
import { HomeChecker } from '../Checker';
import { Evidence, QuoteList } from '../Quotes';

export default function Landing() {
  const examples = checkSamples();
  const lead = headline(rawCatalog as Catalog);

  return (
    <LandingMotion>
      <div className="landing">
        <header className="l-nav">
          <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
            <Logo />
          </a>
          <nav aria-label="이 페이지">
            <a href="#mirrors">얼굴에 발라 보기</a>
            <a href="#changed">달라진 답</a>
            <a href="#finding">이번 주 발견</a>
            <a href="#answers">답하는 방법</a>
            <a href="#shelf">종류별로 보기</a>
          </nav>
          <a className="l-cta small" href="/vanity">
            화장대 열기
          </a>
        </header>

        <main>
          {/* 히어로 */}
          <section className="l-hero">
            <div className="l-hero-copy">
              <h1 className="l-hero-title">
                이 화장품,
                <br />
                사도 될까요?
              </h1>
              <p className="l-hero-sub">같은 질문도 다음 주에 물으면 맨 먼저 나오는 제품이 바뀌곤 해요. 사기 전에, 집에 있는 것과 쓰임이 겹치는지 먼저 확인하세요.</p>
            </div>
            <section className="l-check" aria-label="사기 전에 확인하기">
              <HomeChecker />
            </section>
            <Followed {...lead} />
          </section>

          <Mirrors cream={{ ...start, category, count }} lip={lipMirror()} weeks={`${shortDate(followed.weeks[0])}~${shortDate(followed.weeks.at(-1)!)} 주 측정`} />
          <FaceLinks />
          <Changed />
          <Finding start={lead.start.slug} />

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

          {/* 3D 화장대 */}
          <section className="l-section l-stage" aria-labelledby="stage-title">
            <div>
              <h2 id="stage-title" className="l-h2">
                가진 화장품을 올려 두면, 다음엔 바로 비교돼요
              </h2>
              <p className="l-lead">가입 없이 이 브라우저에만 저장해요.</p>
            </div>
            <VanityVisual saved={demoSaved()} chips={[`${SKIN_LABEL[SAMPLE_PROFILE.skin]} 피부`, `${CONCERN_LABEL[SAMPLE_PROFILE.concern]} 고민`]} />
          </section>

          {/* 종류별 선반 */}
          <section id="shelf" className="l-section" aria-labelledby="shelf-title">
            <div>
              <h2 id="shelf-title" className="l-h2">
                사도 된다면, 종류별로 찾아보세요
              </h2>
              <p className="l-lead">
                GenRank.com이 AI 6곳에 물은 질문 {totalQuestions}개와 분야 순위에서 제품 {totalProducts}개를 모았어요.
              </p>
            </div>
            <ul className="l-shelf">
              {CATEGORIES.map((c) => (
                <li key={c.id}>
                  <a href={`/c/${c.id}`} className="l-shelf-item" style={{ viewTransitionName: `product-${c.id}` }}>
                    <Spin3D category={c.id} src={`/landing/product-${c.id}.webp`} alt="" width={640} height={800} sizes="140px" />
                    <span className="l-shelf-name">{c.label}</span>
                    <span className="l-shelf-n">질문 {questionCount(c.id)}개</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </main>

        <footer className="l-foot">
          <p>
            출처:{' '}
            <a href={GENRANK_SITE} target="_blank" rel="noopener">
              GenRank.com
            </a>
            , {weekText}. GenRank의 AI 답변 데이터를 바탕으로 이 서비스가 정한 규칙으로 고른 결과이며, GenRank의 공식 추천이 아니에요.
          </p>
          <p className="l-foot-links">
            <a href="/layers">얼굴에 쌓아 보기</a>
            <a href="/recommendBySkin">화장 입혀 보기</a>
            <a href="/vanity">내 화장대</a>
            {CATEGORIES.map((c) => (
              <a key={c.id} href={`/c/${c.id}`}>
                {c.label}
              </a>
            ))}
          </p>
        </footer>
        {/* 예전 공유 링크(/#share=)는 화장대 화면으로 보냅니다 */}
        <script
          dangerouslySetInnerHTML={{ __html: "if(location.hash.indexOf('share=')>-1)location.replace('/vanity'+location.hash);" }}
        />
        <SpinCanvasMount />
      </div>
    </LandingMotion>
  );
}
