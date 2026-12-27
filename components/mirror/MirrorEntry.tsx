import css from './entry.module.css';

/** 첫 화면 머리의 (거울 보며 배우기). 좁은 화면에서는 손거울 그림만 보이고 이름은 화면 낭독기가 읽습니다. */
export function MirrorEntry() {
  return (
    <a className={css.entry} href="/mirror" aria-label="거울 보며 배우기">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="8.75" r="6.5" />
        <path d="M12 15.25v6.5M8.75 8.25a3.4 3.4 0 0 1 2.6-2.8" />
      </svg>
      <span className={css.name}>거울 보며 배우기</span>
    </a>
  );
}
