/**
 * 겹친 만큼만 진해지는 자국. 칸 하나가 AI 한 곳입니다.
 * 가진 것을 꼽은 AI와 살 것을 꼽은 AI를 한 겹씩 칠하고, 둘 다 꼽은 AI의 칸만 두 겹이 됩니다. 폭은 AI 수 ÷ 전체 AI 수입니다.
 * 둘 다 꼽은 AI가 없으면 두 자국은 맞닿기만 합니다. 이때는 글로도 밝힙니다.
 */
import type { CSSProperties } from 'react';
import type { CheckResult } from '@/lib/check';

/** 판정의 이유 한 문장. 함께 꼽은 AI 수만 굵게 적습니다. */
export function Because({ result }: { result: CheckResult }) {
  const text = result.body;
  const n = (result.reason === 'covered' || result.reason === 'weak') && result.evidence?.both ? `${result.evidence.both}곳` : null;
  const at = n ? text.indexOf(`중 ${n}`) + 2 : 0;
  return n ? (
    <>
      {text.slice(0, at)}
      <b>{n}</b>
      {text.slice(at + n.length)}
    </>
  ) : (
    <>{text}</>
  );
}

/** 판정 제목 옆에 두는 작은 자국. 폭의 비율은 아래의 큰 자국과 같고, 아래에 겹친 AI 수를 적습니다. */
export function CoatsMark({ evidence }: { evidence: Ev }) {
  const { aiTotal, candidate, own, both } = evidence;
  if (own == null || !both) return null;
  return (
    <span className="coats-mark" style={{ '--total': aiTotal, '--own': own, '--new': candidate, '--from': own - both } as CSSProperties} aria-hidden>
      <span>
        <i className="own" />
        <i className="new" />
      </span>
      겹침 {both}곳
    </span>
  );
}

type Ev = Pick<NonNullable<CheckResult['evidence']>, 'aiTotal' | 'candidate' | 'own' | 'both'>;

export function Coats({ evidence }: { evidence: Ev }) {
  const { aiTotal, candidate, own, both } = evidence;
  if (own == null || both == null) return null;
  return (
    <div className="coats" style={{ '--total': aiTotal, '--own': own, '--new': candidate, '--from': own - both, '--both': both } as CSSProperties}>
      <div className="coats-area" aria-hidden>
        <i className="own" />
        <i className="new" />
        {both > 0 && <b>{both}곳</b>}
      </div>
      <p>
        {both > 0 ? (
          <>
            AI {aiTotal}곳 중 <strong>{both}곳이 둘 다</strong> 꼽았어요.
          </>
        ) : (
          <>같은 질문의 답이지만, 둘 다 꼽은 AI는 없어요.</>
        )}{' '}
        <span>
          가진 것 {own}곳, 살 것 {candidate}곳
        </span>
      </p>
    </div>
  );
}
