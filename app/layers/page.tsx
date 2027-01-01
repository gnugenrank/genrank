/** /layers: 산 크림을 얼굴에 한 겹씩 쌓아 봅니다. 명세는 docs/FACE_LAYERS_SPEC.md */
import type { Metadata } from 'next';
import { Layers } from '@/components/layers/Layers';
import css from '@/components/layers/layers.module.css';
import { Logo } from '@/components/Logo';
import { categoryLabel } from '@/lib/config';
import { unitOf } from '@/lib/followed';
import { GENRANK_SITE } from '@/lib/genrank-links';
import { BODY, CREAM_A_DAY, FACE, JAR, SOURCES, layers, spanText, timesText } from '@/lib/layers';
import { weekText } from '@/lib/week';
import { category, count, start, thick } from './start';
import '../landing.css';

const bought = `${categoryLabel(category)} ${count}${unitOf(category)}`;
export const metadata: Metadata = {
  title: `AI 말대로 산 ${bought}, 얼굴에 다 바르면 ${thick} | 한 겹`,
  description: `AI가 맨 먼저 꼽은 제품을 8주 동안 매번 샀다면 ${bought}. 얼굴에 한 번에 다 바르면 ${thick}예요. 내가 가진 크림과 선크림으로도 쌓아 보세요.`,
  alternates: { canonical: '/layers' },
};

export default function LayersPage() {
  const five = layers('sun', 5);
  return (
    <div className="landing band-page room-sky">
      <header className="l-nav">
        <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        <a className="l-cta small" href="/">
          사기 전에 확인하기
        </a>
      </header>
      <main className={css.main}>
        <div className="band tint sky">
          <h1>얼굴에 쌓아 보기</h1>
          <p>AI 말대로 산 크림, 얼굴에 다 바르면 몇 mm일까요?</p>
        </div>
        <Layers start={start} />

        <h2>선크림은 어디에 바르느냐로 달라져요</h2>
        <p>
          선크림 5개를 얼굴에만 하루 한 번 바르면 {spanText(five.days)}을 써요. 같은 5개를 온몸에 바르면 {timesText(five.body)}. 얼굴에만 바른다면 있는 것부터, 바닷가에 간다면 넉넉히 챙기세요.
        </p>

        <details className={css.how}>
          <summary>어떻게 셌나, 무엇을 가정했나</summary>
          <ul>
            <li>
              두께: 통 수 × {JAR}ml ÷ 얼굴 넓이 {FACE}cm². 넓이는 <a href={SOURCES.gnm}>GNM v4.0</a>의 기본 얼굴에서 눈 주위와 입술을 빼고 쟀어요. 실제 얼굴이나 한국인 평균이 아니에요. 어디까지를 얼굴로 보느냐에 따라 1mm쯤 달라져서 정수로만 적어요.
            </li>
            <li>
              크림을 쓰는 기간: 하루 {CREAM_A_DAY}g. <a href={SOURCES.cream}>유럽 소비자안전위원회 지침</a>에 실린, 많이 바르는 쪽 10% 지점의 양이에요. 보통은 더 오래 써요. 손끝 한 마디는 <a href={SOURCES.tip}>연고 양을 재는 단위</a>이고 약 0.5g으로 봤어요.
            </li>
            <li>
              선크림: 1cm²에 2mg. <a href={SOURCES.sun}>SPF를 잴 때 바르는 양</a>이고, 실제로는 그 4분의 1쯤만 바른다고 해요. 온몸 넓이는 GNM의 몸 모델에서 잰 {BODY.toLocaleString()}cm²예요.
            </li>
            <li>
              내 사진: 얼굴의 점 478개를 찾아 GNM 얼굴의 폭, 턱선, 코, 눈 자리를 맞춰요. 사진 한 장으로는 옆모습을 알 수 없어 대략 닮은 정도예요. 사진과 얼굴 점은 서버로 보내지 않고, 화면을 닫으면 사라져요.
            </li>
            <li>한 통은 모두 {JAR}ml, 1ml는 1g으로 봤어요. 실제 용량은 제품마다 달라요.</li>
            <li>산 개수는 실제 구매가 아니라, GenRank.com이 매주 같은 AI에게 같은 질문을 해서 모은 답으로 해 본 가정이에요. 3D 얼굴의 크림 두께는 부풀리지 않은 실제 비율이에요.</li>
          </ul>
        </details>
        <p className={css.foot}>
          출처: <a href={GENRANK_SITE}>GenRank.com</a>, {weekText}. 3D 얼굴: GNM Head, Google LLC, <a href="/models/GNM-LICENSE.txt">Apache 2.0</a>. 얼굴 부분만 뽑아 줄였어요. 얼굴 점 찾기: MediaPipe, Google LLC, Apache 2.0.
        </p>
      </main>
    </div>
  );
}
