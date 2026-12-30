/** 화장대와 같은 와인색 틀, 황동선, 전구. lit이면 전구가 켜집니다 */
export function MirrorFrame({ lit }: { lit?: boolean }) {
  return (
    <svg className="mir-frame" data-lit={lit} viewBox="0 0 400 480" aria-hidden>
      <path className="wood" d="M14 480V200a186 186 0 0 1 372 0v280" />
      <path className="brass" d="M29 480V200a171 171 0 0 1 342 0v280" />
      <path className="bulbs" pathLength={190} d="M14 470V200a186 186 0 0 1 372 0v270" />
    </svg>
  );
}
