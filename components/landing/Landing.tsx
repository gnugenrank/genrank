/**
 * 첫 화면(/). 네 구역뿐입니다: 물음과 얼굴, 할 수 있는 것, 이번 주 발견 하나, 종류별 선반.
 * 원문, 표, 답하는 방법은 /found에 있습니다. 여기에 구역을 더하지 말고 /found에 더하세요.
 * 글과 데이터는 모두 서버에서 그려 첫 HTML에 들어갑니다. 움직임은 ./Motion.tsx, landing.css에 있습니다.
 */
import type { CSSProperties } from 'react';
import { CATEGORIES } from '@/lib/config';
import { GENRANK_SITE } from '@/lib/genrank-links';
import { Logo } from '@/components/Logo';
import { questionCount } from '@/lib/landing';
import { weekText } from '@/lib/week';
import { followed } from '@/lib/followed';
import { shortDate } from '@/lib/later';
import { lipMirror } from '@/lib/mirrors';
import { category, start } from '@/app/layers/start';
import { LandingMotion, Seen } from './Motion';
import { Brief } from './Brief';
import { Can } from './Can';
import { Hold } from './Hold';
import { Spin3D, SpinCanvasMount } from './Spin3D';
import { HomeChecker } from '../Checker';

export default function Landing() {
  return (
    <LandingMotion>
      <div className="landing">
        <header className="l-nav">
          <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
            <Logo />
          </a>
          <nav aria-label="이 페이지">
            <a href="#can">할 수 있는 것</a>
            <a href="/found">이번 주 발견</a>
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
              <p className="l-hero-sub">사기 전에, 집에 있는 것과 쓰임이 겹치는지 확인하세요. <a href="#check">살 제품 바로 넣기</a></p>
            </div>
            <section id="check" className="l-check" aria-label="사기 전에 확인하기">
              <HomeChecker />
            </section>
            <Hold {...start} category={category} />
          </section>

          <Can lip={lipMirror()} weeks={`${shortDate(followed.weeks[0])}~${shortDate(followed.weeks.at(-1)!)} 주 측정`} />
          <Brief />

          {/* 종류별 선반 */}
          <section id="shelf" className="l-section" aria-labelledby="shelf-title">
            <h2 id="shelf-title" className="l-h2">
              사도 된다면, 종류별로
            </h2>
            <Seen>
            <ul className="l-shelf">
              {CATEGORIES.map((c, i) => (
                <li key={c.id} style={{ '--i': i } as CSSProperties}>
                  <a href={`/c/${c.id}`} className="l-shelf-item" style={{ viewTransitionName: `product-${c.id}` }}>
                    <Spin3D category={c.id} src={`/landing/product-${c.id}.webp`} alt="" width={640} height={800} sizes="140px" />
                    <span className="l-shelf-name">{c.label}</span>
                    <span className="l-shelf-n">질문 {questionCount(c.id)}개</span>
                  </a>
                </li>
              ))}
            </ul>
            </Seen>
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
            <a href="/mirror">바르는 법 배우기</a>
            <a href="/tone">내 피부 호수 재기</a>
            <a href="/vanity">내 화장대</a>
            <a href="/found">이번 주 발견</a>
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
