'use client';
/**
 * 첫 화면의 거울 두 개. 메뉴 대신 이 거울이 /layers와 /recommendBySkin으로 들어가는 문입니다.
 * 거울 앞에서 통 수와 립 색을 바꿔 보고, 고른 그대로 안으로 들어갑니다. 첫 모습은 서버에서도 그려 첫 HTML에 들어갑니다.
 */
import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import { categoryLabel } from '@/lib/config';
import { unitOf } from '@/lib/followed';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { josa } from '@/lib/josa';
import { layers, mmText, spanText, timesText, type LayerCategory } from '@/lib/layers';
import type { LipMirror } from '@/lib/mirrors';
import { studioUrl } from '@/lib/studio-url';
import { cutoutBackground } from './Cutout';

const MAX = 6;
/** /recommendBySkin의 기본 얼굴(sample.png)에서 입술 자리. models.mjs의 geometry('female')와 같은 점입니다 */
const LIPS = 'M397 684L440 678L485 669L510 673L535 669L581 676L624 681L588 713L552 739L511 748L470 740L434 715Z';

/** 화장대와 같은 거울 틀. 전구는 거울을 가리키거나 초점을 두면 켜집니다 */
function Mirror({ href, label, name, children }: { href: string; label: string; name: string; children: ReactNode }) {
  return (
    <a className="mir-door" href={href} aria-label={label}>
      <span className="mir-glass" style={{ viewTransitionName: name }}>
        {children}
      </span>
      <svg className="mir-frame" viewBox="0 0 400 480" aria-hidden>
        <path className="wood" d="M14 480V200a186 186 0 0 1 372 0v280" />
        <path className="brass" d="M29 480V200a171 171 0 0 1 342 0v280" />
        <path className="bulbs" pathLength={190} d="M14 470V200a186 186 0 0 1 372 0v270" />
      </svg>
    </a>
  );
}

export function Mirrors({ cream, lip, weeks }: { cream: { slug: string; ai: string; category: LayerCategory; count: number }; lip: LipMirror | null; weeks: string }) {
  const { category } = cream;
  const label = categoryLabel(category);
  const unit = unitOf(category);
  const [jars, setJars] = useState(Math.min(MAX, cream.count));
  const all = layers(category, jars);

  const [at, setAt] = useState(lip?.start ?? { pick: 0, shade: 0 });
  const pick = lip?.picks[at.pick];
  const shade = pick?.shades[at.shade];

  return (
    <section id="mirrors" className="l-section mir" aria-labelledby="mirrors-title">
      <h2 id="mirrors-title" className="l-h2">
        산 만큼, 얼굴에 발라 보세요
      </h2>
      <p className="l-lead">거울 앞에서 골라 보고, 거울을 누르면 고른 그대로 안으로 들어가요. 안에서는 내 사진으로도 해 볼 수 있어요.</p>
      <div className="mir-pair">
        <article>
          <Mirror name="mirror-layers" href={`/layers#jars=${jars}`} label={`${label} ${jars}${unit}, 내 얼굴에 쌓아 보러 들어가기`}>
            <Image className="mir-bust" src={`/layers/face-${jars}.webp`} alt="" width={840} height={840} sizes="(max-width: 767px) 80vw, 460px" />
          </Mirror>
          <div className="mir-say" aria-live="polite">
            <h3>{mmText(all.mm)}</h3>
            <p>
              {label} {jars}
              {unit}
              {josa(unit, '을', '를')} 얼굴에 한 번에 다 바른 두께예요. {category === 'cream' ? `많이 바르는 사람도 다 쓰는 데 ${spanText(all.days)} 걸려요.` : `온몸에 바르면 ${timesText(all.body)}.`}
            </p>
          </div>
          <div className="mir-jars" role="group" aria-label={`쌓을 ${label} 수`}>
            {Array.from({ length: MAX }, (_, i) => (
              <button key={i} aria-label={`${label} ${i + 1}${unit}`} aria-pressed={jars === i + 1} className={i < jars ? 'on' : ''} onClick={() => setJars(i + 1)}>
                <i style={cutoutBackground(category)} />
              </button>
            ))}
          </div>
          <a className="l-cta" href={`/layers#jars=${jars}`}>
            내 얼굴에 쌓아 보기
          </a>
          <p className="mir-src">
            {cream.ai}가 맨 먼저 꼽은 {label}
            {josa(label, '을', '를')} 8주 동안 매번 샀다면 {cream.count}
            {unit}. 한 {unit}
            {josa(unit, '을', '를')} 50ml로 셌어요. {weeks},{' '}
            <a href={genrankQuestionUrl(cream.slug)} target="_blank" rel="noopener">
              GenRank.com 질문
            </a>
          </p>
        </article>

        <article>
          <Mirror name="mirror-makeup" href={studioUrl(lip && pick ? { ai: lip.ai, slug: lip.slug, lip: pick.name, shade: shade?.label } : {})} label={pick ? `${pick.name} ${shade?.label}, 내 얼굴에 입혀 보러 들어가기` : '내 얼굴에 화장 입혀 보러 들어가기'}>
            <span className="mir-face">
              <Image src="/recommendBySkin/sample.png" alt="" width={1254} height={1254} sizes="(max-width: 767px) 110vw, 620px" />
              {shade && (
                <svg viewBox="0 0 1000 1000" aria-hidden style={{ color: shade.color }}>
                  <path d={LIPS} />
                  <path d={LIPS} />
                </svg>
              )}
            </span>
          </Mirror>
          {lip && pick && shade ? (
            <>
              <div className="mir-say" aria-live="polite">
                <h3>
                  립 {lip.picks.length}개, 색은 {lip.colors}가지
                </h3>
                <p>
                  {lip.ai}가 8주 중 {pick.weeks}번 맨 먼저 꼽은 {pick.name.replace(' - ', ' ')}, {shade.label}. 같은 제품도 색에 따라 얼굴이 달라져요.
                </p>
              </div>
              <div className="mir-shades" role="group" aria-label="립 색">
                {lip.picks.map((p, i) => (
                  <span key={p.name}>
                    {p.shades.map((s, k) => (
                      <button key={s.label} aria-label={`${p.name}, ${s.label}`} aria-pressed={at.pick === i && at.shade === k} style={{ color: s.color }} onClick={() => setAt({ pick: i, shade: k })} />
                    ))}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="mir-say">
              <h3>AI 말대로 화장했다면</h3>
              <p>AI가 8주 동안 꼽은 립, 베이스, 아이를 같은 얼굴에 입혀 보세요.</p>
            </div>
          )}
          <a className="l-cta" href={studioUrl(lip && pick ? { ai: lip.ai, slug: lip.slug, lip: pick.name, shade: shade?.label } : {})}>
            내 얼굴에 입혀 보기
          </a>
          <p className="mir-src">
            색은 제조사 제품 페이지에서 뽑은 참고색이라 실제 발색과 달라요. 얼굴은 예시예요. {weeks}
            {lip && (
              <>
                ,{' '}
                <a href={genrankQuestionUrl(lip.slug)} target="_blank" rel="noopener">
                  GenRank.com 질문
                </a>
              </>
            )}
          </p>
        </article>
      </div>
    </section>
  );
}
