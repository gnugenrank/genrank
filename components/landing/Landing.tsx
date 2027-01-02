/**
 * 첫 화면(/). 첫 구역 하나에 판정과 핵심 기능 네 가지가 모두 보입니다. 그 아래는 쌓이는 얼굴, 이번 주 발견 한 문장, 종류별 선반뿐입니다.
 * 원문, 표, 답하는 방법은 /found에 있습니다. 여기에 구역을 더하지 말고 /found에 더하세요.
 * 글과 데이터는 모두 서버에서 그려 첫 HTML에 들어갑니다. 움직임은 ./Motion.tsx, landing.css에 있습니다.
 */
import type { CSSProperties } from 'react';
import rawCatalog from '@/data/catalog.json';
import { CATEGORIES } from '@/lib/config';
import { GENRANK_SITE } from '@/lib/genrank-links';
import { Logo } from '@/components/Logo';
import { weekText } from '@/lib/week';
import { lipMirror } from '@/lib/mirrors';
import { category, start } from '@/app/layers/start';
import { LandingMotion, Seen } from './Motion';
import { Ask } from './Ask';
import { Brief } from './Brief';
import { answers, own } from './Own';
import { Can } from './Can';
import { Spin3D, SpinCanvasMount } from './Spin3D';

/** 미뤄 둔 제품은 브라우저에만 있어 늦게 나옵니다. 그 한 줄의 자리를 그리기 전에 비워 두어, 아래 내용이 밀리지 않게 합니다. 한 줄이 나오면 Ask가 지웁니다 */
const ROOM = `try{if((JSON.parse(localStorage.getItem('vanity.later.v1'))||[]).length){var s=document.createElement('style');s.id='wait-room';s.textContent=".home .chk:not(:has(.chk-waiting))::before{content:'';height:44px}@media (max-width:767px) and (min-height:801px){.home .ask-mm{display:none}.home .can-list a{height:max(clamp(136px,16.2svh,184px),8.5rem)!important}}";document.head.appendChild(s)}}catch(e){}`;
const products = Object.values(rawCatalog.products);

export default function Landing() {
  return (
    <LandingMotion>
      <div className="landing home">
        <script dangerouslySetInnerHTML={{ __html: ROOM }} />
        <a className="skip" href="#can">
          네 가지 기능으로 건너뛰기
        </a>
        <header className="l-nav">
          <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
            <Logo />
          </a>
          <nav aria-label="이 페이지">
            <a href="/found">이번 주 발견</a>
            <a href="#shelf">종류별로 보기</a>
          </nav>
          <a className="l-cta small" href="/vanity">
            내 화장대
          </a>
        </header>

        <main>
          <Ask start={{ ...start, category }} doors={<Can lip={lipMirror()} />}>
            <div className="l-hero-copy">
              <h1 className="l-hero-title">
                이 화장품, <br />
                사도 될까요?
              </h1>
              <p className="l-hero-fact">
                <a href="/found#own">
                  AI 답 {answers}편에 “있는 것부터 쓰세요”는 <b>{own.first.length}편</b>
                </a>
              </p>
            </div>
          </Ask>
          <Brief />

          {/* 종류별 선반 */}
          <section id="shelf" className="l-section" aria-labelledby="shelf-title">
            <h2 id="shelf-title" className="l-h2">
              종류별로 AI가 꼽은 화장품
            </h2>
            <Seen>
            <ul className="l-shelf">
              {CATEGORIES.map((c, i) => (
                <li key={c.id} style={{ '--i': i } as CSSProperties}>
                  <a href={`/c/${c.id}`} className="l-shelf-item" style={{ viewTransitionName: `product-${c.id}` }}>
                    <Spin3D category={c.id} src={`/landing/product-${c.id}.webp`} alt="" width={640} height={800} sizes="140px" />
                    <span className="l-shelf-name">{c.label}</span>
                    <span className="l-shelf-n">제품 {products.filter((p) => p.category === c.id).length}개</span>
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
            , {weekText}. GenRank의 AI 답변 데이터를 바탕으로 이 서비스가 정한 규칙으로 고른 결과이며, GenRank의 공식 추천이 아니에요. 얼굴은 예시이고, 립과 베이스 색은 제조사 제품 페이지에서 뽑은 참고색이에요.
          </p>
          <p className="l-foot-links">
            <a href="/layers">얼굴에 쌓아 보기</a>
            <a href="/recommendBySkin">화장 입혀 보기</a>
            <a href="/mirror">바르는 법 배우기</a>
            <a href="/tone#base">내 피부 호수 재기</a>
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
