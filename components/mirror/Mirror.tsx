'use client';
/**
 * /mirror. 루틴 고르기 → 카메라 안내 → 거울 보며 단계 따라 하기.
 * 카메라를 쓸 수 없으면 같은 단계를 얼굴 그림 위에 보여 줍니다. 단계는 버튼을 눌러야만 넘어갑니다.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { Logo } from '@/components/Logo';
import { PROBLEM, closeStream, isInApp, openCamera, openLandmarker, type Problem } from '@/lib/mirror/camera';
import { DRAWING, drawFace, drawGuide } from '@/lib/mirror/draw';
import type { Pt } from '@/lib/mirror/face';
import { AREA_NOTE, ROUTINES, type Routine } from '@/lib/mirror/steps';
import css from './mirror.module.css';

type Stage = 'pick' | 'intro' | 'guide';
/** off: 얼굴 그림, asking: 권한을 기다림, loading: 영상만 나옴, on: 얼굴을 찾음 */
type Cam = 'off' | 'asking' | 'loading' | 'on';
/** 얼굴이 잠깐 끊긴 것은 알리지 않습니다 */
const LOST_AFTER = 600;

export function Mirror() {
  const [stage, setStage] = useState<Stage>('pick');
  const [routine, setRoutine] = useState<Routine>(ROUTINES[0]);
  const [at, setAt] = useState(0);
  const [cam, setCam] = useState<Cam>('off');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [seen, setSeen] = useState(true);
  const [still, setStill] = useState(false);
  const [together, setTogether] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const finder = useRef<FaceLandmarker | null>(null);
  /** 켜는 도중에 끄거나 나가면, 늦게 도착한 카메라를 바로 닫기 위한 번호 */
  const turn = useRef(0);

  const step = routine.steps[at];
  const last = at === routine.steps.length - 1;
  // 같은 곳을 크게 보는 앞 단계만 겹쳐 봅니다. 얼굴 전체를 칠하는 베이스까지 얹으면 경계가 안 보입니다.
  const earlier = useMemo(() => routine.steps.slice(0, at).filter((s) => s.areas && s.zoom === step.zoom), [routine, at, step]);
  const before = useMemo(() => (together ? earlier.flatMap((s) => s.areas!) : []), [together, earlier]);
  const live = cam === 'loading' || cam === 'on';

  const release = useCallback(() => {
    turn.current++;
    closeStream(stream.current);
    stream.current = null;
    finder.current?.close();
    finder.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);
  const stop = useCallback(
    (why: Problem | null = null) => {
      release();
      setCam('off');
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

  // 얼굴 그림 위의 안내
  useEffect(() => {
    if (stage !== 'guide' || cam !== 'off') return;
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    c.width = DRAWING.width;
    c.height = DRAWING.height;
    let id = 0;
    const frame = (time: number) => {
      drawGuide(ctx, drawFace(ctx, step.zoom), { step, time: still ? null : time, px: 2, before });
      if (!still) id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [stage, cam, step, still, before]);

  // 거울 위의 안내. 캔버스는 영상과 픽셀 크기가 같고, 같은 상자 안에서 함께 잘리고 함께 뒤집힙니다.
  useEffect(() => {
    if (stage !== 'guide' || cam === 'off') return;
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (cam !== 'on') return;
    const v = video.current!;
    let id = 0;
    let when = -1;
    let pts: Pt[] | null = null;
    let lastSeen = performance.now();
    const frame = (time: number) => {
      id = requestAnimationFrame(frame);
      if (!finder.current || v.readyState < 2 || !v.videoWidth) return;
      if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
        c.width = v.videoWidth;
        c.height = v.videoHeight;
      }
      if (v.currentTime !== when) {
        when = v.currentTime;
        try {
          const [face] = finder.current.detectForVideo(v, performance.now()).faceLandmarks;
          pts = face ? face.map((p): Pt => [p.x * c.width, p.y * c.height]) : null;
        } catch {
          return stop('model');
        }
        const now = performance.now();
        if (pts) lastSeen = now;
        setSeen(now - lastSeen < LOST_AFTER);
      }
      ctx.clearRect(0, 0, c.width, c.height);
      if (pts) drawGuide(ctx, pts, { step, time: still ? null : time, px: 2, before });
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [stage, cam, step, still, before, stop]);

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
    cam === 'asking' ? '카메라 사용을 허용해 주세요' : cam === 'loading' ? '얼굴을 찾을 준비를 하고 있어요' : cam === 'on' && !seen ? '얼굴을 화면 가운데에 맞춰 주세요' : '';

  return (
    <div className={`app ${css.page} ${stage === 'guide' ? css.guiding : ''}`}>
      <header className={`top ${css.top}`}>
        <a className="brand" href="/" aria-label="한 겹 처음 화면">
          <Logo />
        </a>
        {stage !== 'pick' && !(stage === 'guide' && last) && (
          <button type="button" className={`btn ${css.press}`} onClick={toPick}>
            루틴 고르기
          </button>
        )}
      </header>

      {stage === 'pick' && (
        <main className={css.main}>
          <h1 ref={title} tabIndex={-1} className={css.title}>
            거울 보며 배우기
          </h1>
          <p className={css.lead}>바를 곳과 방향을 얼굴 위에 보여 드려요. 무엇부터 해 볼까요?</p>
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
              <canvas ref={canvas} className={step.zoom && css.close} hidden={cam === 'asking'} role="img" aria-label={`${step.name} 안내 그림. ${step.areas ? `번호 순서대로 ${step.areas.map((a) => a.name).join(', ')}` : `색칠한 곳: ${step.where}`}`} />
            </div>
            <p className={css.status} role="status">
              {status && <span>{status}</span>}
            </p>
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
              {earlier.length > 0 && (
                <label className={css.check}>
                  <input type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} />
                  이전 구역 같이 보기
                </label>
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
                {[step.link, step.more].map(
                  (l) =>
                    l && (
                      <a key={l.href} className={css.link} href={l.href}>
                        {l.text}
                      </a>
                    ),
                )}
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
                <button type="button" className={`btn primary ${css.press} ${css.next}`} onClick={() => setAt(at + 1)}>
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
