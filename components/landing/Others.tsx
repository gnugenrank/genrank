/** 기능 하나를 쓰고 난 뒤 이어 갈 나머지 세 기능. 첫 화면의 타일과 같은 그림을 작게 씁니다. */
import { lipMirror } from '@/lib/mirrors';
import { doors } from './Can';
import '@/app/landing.css';

export function Others({ now }: { now: '/layers' | '/recommendBySkin' | '/mirror' | '/tone' }) {
  return (
    <section className="others" aria-labelledby="others-title">
      <h2 id="others-title">이어서 해 보기</h2>
      <ul className="can-list">
        {doors(lipMirror())
          .filter((d) => !d.href.startsWith(now))
          .map((d) => (
            <li key={d.title}>
              <a href={d.href} className={`tint ${d.color}`}>
                <strong>{d.title}</strong>
                <span className="door-art" aria-hidden>
                  {d.scene}
                </span>
              </a>
            </li>
          ))}
      </ul>
    </section>
  );
}
