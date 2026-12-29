import type { Metadata } from 'next';
import { Logo } from '@/components/Logo';
import Backtest from '@/components/tone/Backtest';
import { SAME_BELOW } from '@/lib/shade';
import '../../landing.css';
import '../tone.css';

/** 만드는 사람이 측정을 검증하는 화면입니다. 검색에는 내보내지 않습니다. */
export const metadata: Metadata = {
  title: '색 재기 백테스트 | 한 겹',
  description: '같은 얼굴을 여러 조명에서 찍은 사진으로, 피부색 측정이 조명마다 얼마나 흔들리는지 확인하는 화면이에요.',
  alternates: { canonical: '/tone/backtest' },
  robots: { index: false, follow: false },
};

export default function BacktestPage() {
  return (
    <div className="landing">
      <header className="l-nav">
        <a href="/" className="l-brand" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        <a className="l-cta small" href="/tone">
          색 겹침 확인하기
        </a>
      </header>
      <main className="tone-main">
        <h1>색 재기 백테스트</h1>
        <p className="tone-lead">
          같은 얼굴이면 조명이 달라도 같은 결과가 나와야 해요. 여러 조명에서 찍은 사진을 한 번에 재서, 보정 방법마다 결과가 얼마나 흔들리는지 봐요. 사진은 이 기기
          안에서만 다루고 저장하거나 보내지 않아요.
        </p>

        <h2>사진 준비</h2>
        <ol className="tone-how">
          <li>한 사람당 4~5곳에서 찍어요. 예: 창가, 형광등, 전구색 조명, 어두운 방, 야외 그늘.</li>
          <li>곳마다 흰 종이를 얼굴 옆에 든 사진을 찍어요. 자동 보정만 볼 때는 종이가 없어도 돼요.</li>
          <li>
            파일 이름의 첫 낱말을 사람 이름으로 맞춰요. 예: <code>민지_창가.jpg</code>, <code>민지_형광등.jpg</code>. 같은 이름끼리 한 묶음으로 견줘요.
          </li>
          <li>사진을 고른 뒤, 표의 작은 사진에서 흰 종이를 누르면 흰 종이 보정 값이 채워져요.</li>
        </ol>

        <Backtest />

        <h2>표 읽는 법</h2>
        <ul className="tone-how">
          <li>
            <b>피부색이 흔들린 정도</b>: 한 묶음의 피부색이 평균에서 가장 멀리 벗어난 색 차이(CIEDE2000)예요. {SAME_BELOW}보다 작으면 눈으로 구분하기 어려운 정도예요.
          </li>
          <li>
            <b>밝기·톤이 같게 나온 비율</b>: 한 묶음에서 가장 많이 나온 단계가 차지한 비율이에요. 100%면 조명이 달라도 같은 답이 나온 거예요.
          </li>
          <li>
            <b>자동 보정이 흰 종이 보정에서 벗어난 정도</b>: 흰 종이를 정답으로 볼 때 자동 보정이 얼마나 다른지예요. 흰 종이는 밝기도 맞추고 자동 보정은 색만 맞추므로 밝기
            차이가 함께 들어 있어요.
          </li>
          <li>
            <b>잰 호수와 실제 호수</b>: 묶음 이름 아래에서 그 사람이 실제로 쓰는 호수를 고르면, 사진으로 잰 호수가 얼마나 다른지 나와요. 흰 종이 보정 줄의 차이가 여러 사람에게서
            같은 쪽으로 나오면 밝기를 호수로 바꾸는 눈금(<code>lib/tone.ts</code>의 <code>HO_POINTS</code>)을 그만큼 옮겨야 해요.
          </li>
          <li>얼굴 찾기가 ‘안내선’이면 얼굴 위치를 자동으로 찾지 못해 가운데 타원 기준으로 쟀다는 뜻이에요. 그런 사진은 얼굴이 가운데 있어야 값이 맞아요.</li>
        </ul>
      </main>
    </div>
  );
}
