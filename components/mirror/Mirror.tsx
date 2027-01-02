'use client';
/**
 * /mirror. 루틴 고르기 → 카메라 안내 → 거울 보며 단계 따라 하기.
 * 카메라를 쓸 수 없으면 같은 단계를 얼굴 그림 위에 보여 줍니다. 단계는 버튼을 눌러야만 넘어갑니다.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { HowFace } from '@/components/HowFace';
import { Logo } from '@/components/Logo';
import { PROBLEM, closeStream, isInApp, openCamera, openLandmarker, type Problem } from '@/lib/mirror/camera';
import { DRAWING, DRAWN, drawFace, drawGuide } from '@/lib/mirror/draw';
import type { Pt } from '@/lib/mirror/face';
import { AREA_NOTE, ROUTINES, type Routine } from '@/lib/mirror/steps';
import { centered, closeView, follow, glide, steady, wholeView, type Side, type View } from '@/lib/mirror/view';
import css from './mirror.module.css';

type Stage = 'pick' | 'intro' | 'guide';
/** off: 얼굴 그림, asking: 권한을 기다림, loading: 영상만 나옴, on: 얼굴을 찾음 */
type Cam = 'off' | 'asking' | 'loading' | 'on';
/** 얼굴이 잠깐 끊긴 것은 알리지 않습니다 */
const LOST_AFTER = 600;

/** children은 고르는 화면의 끝에 이어 붙는 다른 기능입니다 */
export function Mirror({ children }: { children?: ReactNode }) {
  const [stage, setStage] = useState<Stage>('pick');
  const [routine, setRoutine] = useState<Routine>(ROUTINES[0]);
  const [at, setAt] = useState(0);
  const [cam, setCam] = useState<Cam>('off');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [seen, setSeen] = useState(true);
  /** 얼굴이 화면 가운데 있으면 맞춤선을 옅게 합니다 */
  const [mid, setMid] = useState(false);
  const [still, setStill] = useState(false);
  /** 멈춘 장면은 멈춘 영상 그대로라서 따로 저장되는 것이 없습니다 */
  const [frozen, setFrozen] = useState(false);
  const [full, setFull] = useState(false);
  const [side, setSide] = useState<Side>('left');
  const [together, setTogether] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const finder = useRef<FaceLandmarker | null>(null);
  const points = useRef<Pt[] | null>(null);
  const view = useRef<View | null>(null);
  /** 얼굴을 찾은 바로 그 장면. 크게 볼 때 영상과 표시가 어긋나지 않게 함께 그립니다 */
  const shot = useRef<HTMLCanvasElement | null>(null);
  /** 켜는 도중에 끄거나 나가면, 늦게 도착한 카메라를 바로 닫기 위한 번호 */
  const turn = useRef(0);

  const step = routine.steps[at];
  const last = at === routine.steps.length - 1;
  // 같은 곳을 크게 보는 앞 단계만 겹쳐 봅니다. 얼굴 전체를 칠하는 베이스까지 얹으면 경계가 안 보입니다.
  const earlier = useMemo(() => routine.steps.slice(0, at).filter((s) => s.areas && (s.zoom === 'lips') === (step.zoom === 'lips')), [routine, at, step]);
  const before = useMemo(() => (together ? earlier.flatMap((s) => s.areas!) : []), [together, earlier]);
  const zoom = full ? undefined : step.zoom;
  const live = cam === 'loading' || cam === 'on';
  // 눈이나 입술을 크게 볼 때는 화면이 얼굴을 따라가므로 맞춤선이 필요 없습니다
  const aim = live && !frozen && (!zoom || !seen || cam === 'loading');

  const release = useCallback(() => {
    turn.current++;
    closeStream(stream.current);
    stream.current = null;
    finder.current?.close();
    finder.current = null;
    points.current = null;
    view.current = null;
    shot.current = null;
    if (video.current) {
      video.current.srcObject = null;
      video.current.removeAttribute('style');
    }
  }, []);
  const stop = useCallback(
    (why: Problem | null = null) => {
      release();
      setCam('off');
      setFrozen(false);
      setProblem(why);
    },
    [release],
  );

  const start = async () => {
    release();
    const mine = turn.current;
    setStage('guide');
    setProblem(null);
    setSeen(true);
    setMid(false);
    setFrozen(false);
    setCam('asking');
    try {
      const s = await openCamera();
      if (mine !== turn.current) return closeStream(s);
      stream.current = s;
      s.getVideoTracks()[0].addEventListener('ended', () => mine === turn.current && stop('lost'));
      const v = video.current!;
      v.srcObject = s;
      await v.play().catch(() => {});
      if (mine !== turn.current) return;
      setCam('loading');
      const f = await openLandmarker();
      if (mine !== turn.current) return f.close();
      finder.current = f;
      setCam('on');
    } catch (e) {
      if (mine === turn.current) stop(typeof e === 'string' && e in PROBLEM ? (e as Problem) : 'busy');
    }
  };

  // 다른 화면으로 가거나 탭을 닫으면 카메라를 끕니다. 뒤로 가기로 돌아왔을 때는 꺼진 채로 보입니다.
  useEffect(() => {
    const leave = () => stop();
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      release();
    };
  }, [stop, release]);

  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const set = () => setStill(q.matches);
    set();
    q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);

  // 화면이 바뀌면 새 제목으로 초점을 옮깁니다. 처음 열었을 때는 옮기지 않습니다.
  const shown = useRef<Stage>('pick');
  useEffect(() => {
    if (shown.current === stage) return;
    shown.current = stage;
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [stage]);

  // 단계 목록에서 지금 단계가 보이게 옆으로만 밉니다
  useEffect(() => {
    const now = list.current?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    if (now) list.current!.scrollLeft = now.offsetLeft - (list.current!.clientWidth - now.offsetWidth) / 2;
  }, [stage, at, routine]);

  // 얼굴 그림이나 거울 위의 안내. 캔버스는 화면 상자와 크기가 같고, 영상과 같은 자리 계산(view)을 씁니다.
  useEffect(() => {
    if (stage !== 'guide') return;
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    const v = video.current!;
    const box = c.parentElement!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    if (cam === 'asking' || cam === 'loading') return;
    const mirrored = cam === 'on';
    let id = 0;
    let when = -1;
    let past = performance.now();
    let lastSeen = past;
    let settled = false;
    let drawn = '';
    let goal: View | null = null;
    if (still) view.current = null;
    const frame = (time: number) => {
      id = requestAnimationFrame(frame);
      if (mirrored && (!finder.current || v.readyState < 2 || !v.videoWidth)) return;
      const now = performance.now();
      const size = { w: box.clientWidth, h: box.clientHeight };
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
      if (!mirrored && still && drawn === `${w}x${h}`) return;
      drawn = `${w}x${h}`;
      if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];

      // 멈춘 뒤에는 멈춘 장면에서 한 번만 더 찾고, 그 자리를 그대로 씁니다
      if (mirrored && (frozen ? !settled : v.currentTime !== when)) {
        when = v.currentTime;
        try {
          const s = (shot.current ??= document.createElement('canvas'));
          if (s.width !== v.videoWidth || s.height !== v.videoHeight) [s.width, s.height] = [v.videoWidth, v.videoHeight];
          s.getContext('2d')!.drawImage(v, 0, 0);
          const [face] = finder.current!.detectForVideo(s, now).faceLandmarks;
          const next = face?.map((p): Pt => [p.x * v.videoWidth, p.y * v.videoHeight]) ?? null;
          if (next || !frozen) points.current = next && (frozen ? next : steady(points.current, next));
        } catch {
          return stop('model');
        }
        settled = frozen;
        if (points.current) lastSeen = now;
        setSeen(now - lastSeen < LOST_AFTER);
      }

      const src = mirrored ? { w: v.videoWidth, h: v.videoHeight } : { w: DRAWING.width, h: DRAWING.height };
      const pts = mirrored ? points.current : DRAWN;
      // 얼굴을 잠깐 놓치면 보던 자리에 머물고, 오래 안 보이면 전체 화면으로 돌아갑니다
      const lost = !pts && now - lastSeen >= LOST_AFTER;
      const whole = wholeView(size, src, mirrored);
      goal = zoom && pts ? follow(size, src, mirrored, goal, closeView(size, src, mirrored, pts, zoom, side)) : zoom && !lost ? goal : null;
      const to = goal ?? (zoom && !lost && view.current ? view.current : whole);
      view.current = glide(view.current, to, now - past);
      past = now;
      if (mirrored) {
        const [at, face] = [view.current, pts];
        setMid((was) => !!face && centered(size, at, face, was));
      }
      const { k, x, y } = view.current;
      if (mirrored) Object.assign(v.style, { width: `${src.w}px`, height: `${src.h}px`, transform: `matrix(${k}, 0, 0, ${k}, ${x}, ${y})` });

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(k * dpr, 0, 0, k * dpr, x * dpr, y * dpr);
      if (!mirrored) drawFace(ctx);
      else if (shot.current && (zoom || k > whole.k * 1.02)) ctx.drawImage(shot.current, 0, 0);
      if (pts) drawGuide(ctx, pts, { step, time: still ? null : time, px: 1 / k, mirrored, before });
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [stage, cam, step, still, before, zoom, side, frozen, stop]);

  const hold = () => {
    const v = video.current!;
    if (frozen) void v.play().catch(() => {});
    else v.pause();
    setFrozen(!frozen);
  };

  const toPick = () => {
    stop();
    setStage('pick');
  };
  const pick = (r: Routine) => {
    setRoutine(r);
    setAt(0);
    setProblem(null);
    setStage('intro');
  };

  const status =
    cam === 'asking' ? '카메라 사용을 허용해 주세요' : cam === 'loading' ? '얼굴을 찾을 준비를 하고 있어요' : cam === 'on' && !seen ? '얼굴을 가운데 선에 맞춰 주세요' : '';

  return (
    <div className={`app band-page room-butter ${css.page} ${stage === 'guide' ? css.guiding : ''}`}>
      <header className={`top ${css.top}`}>
        <a className="brand" href="/" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        {stage === 'pick' && (
          <a className="btn primary top-go" href="/">
            사기 전에 확인하기
          </a>
        )}
        {stage !== 'pick' && !(stage === 'guide' && last) && (
          <button type="button" className={`btn ${css.press}`} onClick={toPick}>
            루틴 고르기
          </button>
        )}
      </header>

      {stage === 'pick' && (
        <main className={css.main}>
          <div className={`band tint butter ${css.hero}`}>
            <div>
              <h1 ref={title} tabIndex={-1} className={css.title}>
                바르는 법 배우기
              </h1>
              <p className={css.lead}>거울을 보면서, 내 얼굴 위에 표시된 곳을 따라 발라요. 무엇부터 해 볼까요?</p>
            </div>
            <span className={css.face} aria-hidden>
              <HowFace sizes="320px" />
            </span>
          </div>
          <ul className={css.routines}>
            {ROUTINES.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => pick(r)}>
                  <b>{r.name}</b>
                  <span>{r.steps.map((s) => s.name).join(', ')}</span>
                  <small>{r.steps.length}단계</small>
                </button>
              </li>
            ))}
          </ul>
          {children}
        </main>
      )}

      {stage === 'intro' && (
        <main className={css.main}>
          <h1 ref={title} tabIndex={-1} className={css.title}>
            {routine.name}, 거울로 볼까요?
          </h1>
          <p className={css.lead}>내 얼굴 위에 바를 곳과 방향을 표시하려고 카메라를 써요.</p>
          <ul className={css.promise}>
            <li>영상과 얼굴 위치는 저장하지 않아요.</li>
            <li>어디로도 보내지 않고 이 기기 안에서만 써요.</li>
            <li>언제든 끌 수 있고, 이 페이지를 나가면 바로 꺼져요.</li>
          </ul>
          {routine.note && <p className={css.lead}>{routine.note}</p>}
          {isInApp() && (
            <p className={css.note}>
              {PROBLEM.inapp.why} {PROBLEM.inapp.fix}
            </p>
          )}
          <div className={css.actions}>
            <button type="button" className={`btn primary ${css.press}`} onClick={start}>
              카메라 켜기
            </button>
            <button type="button" className={`btn ${css.press}`} onClick={() => setStage('guide')}>
              카메라 없이 그림으로 보기
            </button>
          </div>
        </main>
      )}

      {stage === 'guide' && (
        <main className={css.guide}>
          <div className={css.stage}>
            <div className={live ? css.mirror : css.drawing}>
              <video ref={video} playsInline muted hidden={!live} aria-label="좌우가 바뀐 거울 화면" />
              <canvas ref={canvas} hidden={cam === 'asking'} role="img" aria-label={`${step.name} 안내 그림. ${step.areas ? `번호 순서대로 ${step.areas.map((a) => a.name).join(', ')}` : `색칠한 곳: ${step.where}`}`} />
            </div>
            {aim && (
              <svg className={css.aim} data-mid={mid || undefined} viewBox="0 0 74 100" aria-hidden>
                {[css.edge, css.core].map((c) => (
                  <path key={c} className={c} d="M37 1C58 1 73 18 73 43C73 72 55 99 37 99C19 99 1 72 1 43C1 18 16 1 37 1ZM37 1V99M1 43H73" />
                ))}
              </svg>
            )}
            <p className={css.status} role="status">
              {status && <span>{status}</span>}
            </p>
            {cam === 'on' && (
              <button type="button" className={`btn ${css.press} ${css.hold}`} disabled={!frozen && !seen} onClick={hold}>
                {frozen ? '다시 움직이기' : '화면 멈추기'}
              </button>
            )}
            {cam !== 'off' && (
              <button type="button" className={`btn ${css.press} ${css.off}`} onClick={() => stop()}>
                카메라 끄기
              </button>
            )}
          </div>

          <div className={css.panel}>
            {cam === 'off' && (
              <div className={css.note} role={problem ? 'alert' : undefined}>
                <p>
                  {problem ? `${PROBLEM[problem].why} ${PROBLEM[problem].fix ?? ''} 그동안 얼굴 그림으로 보여 드릴게요.` : '얼굴 그림으로 보고 있어요.'}
                </p>
                <button type="button" className={`btn ${css.press}`} onClick={start}>
                  카메라 켜기
                </button>
              </div>
            )}
            {routine.note && (
              <nav className={css.steps} aria-label="단계 목록" ref={list}>
                <ol>
                  {routine.steps.map((s, i) => (
                    <li key={s.id}>
                      <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)}>
                        {i + 1}. {s.name}
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
            {step.zoom && (
              <div className={css.tools}>
                <div className={css.views} role="group" aria-label="크게 볼 곳">
                  {(step.zoom === 'lips' ? (['left'] as const) : (['left', 'right'] as const)).map((s) => {
                    const on = !full && (step.zoom === 'lips' || side === s);
                    return (
                      <button key={s} type="button" aria-pressed={on} onClick={() => (setFull(false), step.zoom !== 'lips' && setSide(s))}>
                        {step.zoom === 'lips' ? '입술' : s === 'left' ? '왼쪽 눈' : '오른쪽 눈'}
                      </button>
                    );
                  })}
                  <button type="button" aria-label="얼굴 전체" aria-pressed={full} onClick={() => setFull(true)}>
                    전체
                  </button>
                </div>
                {earlier.length > 0 && (
                  <label className={css.check}>
                    <input type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} />
                    이전 구역 같이 보기
                  </label>
                )}
              </div>
            )}
            <div aria-live="polite">
              <div className={css.head}>
                <h1 ref={title} tabIndex={-1}>
                  {step.name}
                </h1>
                <p>
                  <span className="sr">{`${routine.name} ${routine.steps.length}단계 가운데 ${at + 1}단계`}</span>
                  <span aria-hidden>{`${at + 1}/${routine.steps.length}`}</span>
                </p>
              </div>
              <p className={css.say}>{step.say}</p>
              {step.areas && (
                <>
                  <ol className={css.areas}>
                    {step.areas.map((a) => (
                      <li key={a.name}>
                        <p>
                          <b>{a.name}</b> {a.how}
                        </p>
                      </li>
                    ))}
                  </ol>
                  <p className={css.small}>{AREA_NOTE}</p>
                </>
              )}
              <ul className={css.legend}>
                {step.where && (
                  <li>
                    <i className={css.fill} aria-hidden />
                    색칠한 곳: {step.where}
                  </li>
                )}
                {step.checkWhere && (
                  <li>
                    <i className={css.hatch} aria-hidden />
                    빗금 친 곳: {step.checkWhere}
                  </li>
                )}
              </ul>
            </div>
            {step.link && (
              <p className={css.links}>
                <a className={css.link} href={step.link.href}>
                  {step.link.text}
                </a>
              </p>
            )}
            <div className={css.nav}>
              <button type="button" className={`btn ${css.press}`} disabled={at === 0} onClick={() => setAt(at - 1)}>
                이전
              </button>
              {last ? (
                <>
                  <button type="button" className={`btn ${css.press}`} onClick={() => setAt(0)}>
                    처음부터 다시
                  </button>
                  <button type="button" className={`btn primary ${css.press}`} onClick={toPick}>
                    다른 루틴 보기
                  </button>
                </>
              ) : (
                <button type="button" className={`btn primary ${css.press}`} onClick={() => setAt(at + 1)}>
                  다음
                </button>
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
