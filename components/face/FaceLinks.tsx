import css from './face-links.module.css';

/**
 * 첫 화면 거울 두 개 아래에 두는, 얼굴과 카메라를 쓰는 나머지 기능으로 가는 문.
 * 머리줄에 버튼을 늘리면 좁은 너비에서 메뉴가 두 줄로 꺾여서 여기에 모읍니다.
 * 기능을 더할 때는 LINKS에 한 줄만 넣습니다. 머리줄 메뉴가 숨는 휴대폰에서도 보입니다.
 */
export const FACE_LINKS = [
  { href: '/mirror', title: '거울 보며 바르는 법 배우기', say: '카메라에 비친 내 얼굴 위에 바를 순서와 구역을 그려 줘요.' },
  { href: '/tone', title: '내 피부 호수 재기', say: '사진 한 장으로 호수와 톤을 재고, 가진 색과 살 색이 겹치는지 봐요.' },
];

export function FaceLinks() {
  return (
    <nav className={css.wrap} aria-label="얼굴로 더 해 보기">
      <p className={css.lead}>거울 앞에서 더 해 볼 수 있어요</p>
      <ul className={css.list}>
        {FACE_LINKS.map((l) => (
          <li key={l.href}>
            <a className={css.door} href={l.href}>
              <span className={css.text}>
                <strong>{l.title}</strong>
                <span>{l.say}</span>
              </span>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
