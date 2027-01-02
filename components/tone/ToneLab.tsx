'use client';
/**
 * 색 겹침을 내 얼굴에서 확인하는 화면 (/tone).
 * 사진을 찍거나 올리면 피부와 입술 색을 재고, 입술 왼쪽에는 가진 색, 오른쪽에는 살 색을 올려 보여 줍니다.
 *
 * - 사진은 이 기기 안에서만 다루고 저장하거나 보내지 않습니다. 얼굴 위치를 찾는 모델도 이 사이트의 파일을 씁니다. 잰 호수는 (기억하기)를 눌렀을 때만 이 기기에 남깁니다.
 * - 흰 종이는 없어도 됩니다. 없으면 사진의 밝은 곳으로 조명 색을 어림하고, 있으면 눌러서 더 정확하게 잽니다.
 * - 얼굴 위치를 찾지 못하거나 모델을 받지 못하면 안내선 기준으로 재고, 그렇게 쟀다고 알립니다.
 * - 계산은 모두 lib/tone.ts와 lib/shade.ts에 있습니다. 이 파일은 카메라와 그림만 맡습니다.
 */
import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readSaved, savedSentence, toSaved, writeSaved, type SavedSkin } from '@/lib/tone-saved';
import { todayLocal } from '@/lib/usage';
import { fromLive, mergeLive, type Picked } from '@/lib/tone-colors';
import { compareHex, shadeSentence, type Shade } from '@/lib/shade';
import { findRegions, fit, readPhoto } from './photo';
import {
  BASE_KINDS, CONFIDENCE_LABEL, ISSUE_TEXT, KIND_LABEL, LIP_KINDS, OPACITY, PAPER, checkQuality, compareApplied, guideOval,
  correct, FEEL_LABEL, HO_STEPS, UNDERTONE_LABEL, anchorFromShade, fitShades, skinShade, hexToLin, hitSpot, isUsableWhite, moveSpot, scaleLips, spotAt, SPOT_LABEL, linToRgb, measure, pixelsIn, productTone, productToneText, rgbToHex, robustMean, skinDistance, toneOf, linToLab,
  type Anchor, type Feel, type Kind, type Lin, type Regions, type Spot, type Undertone,
} from '@/lib/tone';

export type ShadeProduct = { id: string; name: string; category: 'lip' | 'base'; shades: Shade[]; source: string; url: string; auto: boolean };
type Mode = 'lip' | 'base';
type Pick = 'white' | 'own' | 'cand';
type Choice = { hex: string; kind: Kind; label: string; /** 확인한 색상에서 골랐을 때의 호수와 색 이름 */ shade?: string };
type Shot = { data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number; regions: Regions; face: boolean; by: 'mesh' | 'skin' | 'guide' };

const FRAMES = 5;
const ANCHOR_KEY = 'hangyeop:tone-anchor:v1';

const START: Record<Mode, { own: Choice; cand: Choice }> = {
  lip: { own: { hex: '#c4485c', kind: 'tint', label: '예시 색' }, cand: { hex: '#bc4a66', kind: 'tint', label: '예시 색' } },
  base: { own: { hex: '#e3bfa3', kind: 'cushion', label: '예시 색' }, cand: { hex: '#d9b08f', kind: 'cushion', label: '예시 색' } },
};

const css = (lin: Lin) => rgbToHex(linToRgb(lin));

export default function ToneLab({ products: saved, live = [] }: { products: ShadeProduct[]; live?: Picked[] }) {
  /**
   * 저장해 둔 색이 없는 제품은 /recommendBySkin의 색상 주소(/recommendBySkin/colors)에서 받아 옵니다.
   * 그 주소가 브랜드 페이지를 읽어 주므로 이 화면은 밖으로 요청하지 않습니다. 못 받으면 그 제품만 목록에서 빠집니다.
   */
  const [products, setProducts] = useState(saved);
  useEffect(() => {
    let off = false;
    (async () => {
      for (const p of live) {
        try {
          const res = await fetch(`/recommendBySkin/colors?product=${encodeURIComponent(p.name)}`);
          if (!res.ok) continue;
          const got = fromLive(p, await res.json());
          if (off) return;
          if (got) setProducts((list) => mergeLive(list, got));
        } catch {
          /* 받지 못한 제품은 건너뜁니다 */
        }
      }
    })();
    return () => {
      off = true;
    };
  }, [live]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<'start' | 'live' | 'busy' | 'shot'>('start');
  const [mode, setMode] = useState<Mode>('base');
  // 첫 화면의 '내 피부 호수 재기'로 들어오면(#base) 베이스부터 엽니다
  useEffect(() => {
    if (window.location.hash === '#lip') setMode('lip');
  }, []);
  const [choice, setChoice] = useState(START);
  const [shot, setShot] = useState<Shot | null>(null);
  const [white, setWhite] = useState<Lin | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [notice, setNotice] = useState('');
  /** 잴 자리를 끌어서 고치는 중인지. 얼굴 메시로 찾지 못했으면 처음부터 켭니다. */
  const [adjust, setAdjust] = useState(false);
  const drag = useRef<Spot | null>(null);
  /** 키보드로 옮길 표시 */
  const [active, setActive] = useState<Spot>('left');
  const { own, cand } = choice[mode];
  const kinds = mode === 'lip' ? LIP_KINDS : BASE_KINDS;
  const list = useMemo(() => products.filter((p) => p.category === mode), [products, mode]);
  /** 색상값까지 확인한 것만 색 고르기에 씁니다 */
  const colored = useMemo(() => list.map((p) => ({ ...p, shades: p.shades.filter((s): s is Shade & { hex: string } => !!s.hex) })).filter((p) => p.shades.length), [list]);
  const [fitId, setFitId] = useState('');
  /** 평소 쓰는 호수와 톤 (선택). 알려 주면 사진보다 이것을 기준으로 삼습니다. */
  const [anchor, setAnchorState] = useState<Anchor>({});
  // 평소 쓰는 호수는 이 브라우저에만 남깁니다. 다음에 오면 다시 고르지 않아도 됩니다.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ANCHOR_KEY) ?? 'null') as Anchor | null;
      if (saved && typeof saved === 'object' && (saved.ho === undefined || HO_STEPS.includes(saved.ho))) setAnchorState(saved);
    } catch {
      /* 저장값이 없거나 깨졌으면 처음부터 */
    }
  }, []);
  const setAnchor = (a: Anchor) => {
    setAnchorState(a);
    try {
      localStorage.setItem(ANCHOR_KEY, JSON.stringify(a));
    } catch {
      /* 저장하지 못해도 이번에는 그대로 씁니다 */
    }
  };
  const fitProduct = list.find((p) => p.id === fitId) ?? list[0];

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  /** 기억해 둔 내 피부 호수. 다른 페이지(/mirror 베이스 단계 등)가 읽어 씁니다 */
  const [kept, setKept] = useState<SavedSkin | null>(null);
  useEffect(() => setKept(readSaved()), []);


  /* ---------- 사진 받기 ---------- */

  const finish = useCallback(async (data: Uint8ClampedArray<ArrayBuffer>, w: number, h: number) => {
    const c = canvas.current!;
    c.width = w;
    c.height = h;
    c.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0);
    const found = await findRegions({ data, w, h });
    setShot({ data, w, h, ...found });
    setAdjust(!found.face);
    setWhite(null);
    setPick(null);
    setNotice('');
    setPhase('shot');
  }, []);

  const openCamera = useCallback(async () => {
    setNotice('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice('이 브라우저에서는 카메라를 쓸 수 없어요. 사진을 올려서 확인해 주세요.');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      const v = (video.current ??= document.createElement('video'));
      v.playsInline = true;
      v.muted = true;
      v.srcObject = s;
      await v.play();
      setShot(null);
      setPhase('live');
    } catch (e) {
      stop();
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      setNotice(denied ? '카메라 사용을 허용하지 않았어요. 주소창의 카메라 설정을 바꾸거나, 사진을 올려서 확인해 주세요.' : '카메라를 열지 못했어요. 다른 앱이 쓰고 있는지 확인하거나, 사진을 올려 주세요.');
    }
  }, [stop]);

  // 찍기 전: 거울처럼 좌우를 뒤집어 보여 주고 안내선을 그립니다
  useEffect(() => {
    if (phase !== 'live') return;
    const c = canvas.current!;
    const v = video.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const draw = () => {
      if (v.videoWidth) {
        const [w, h] = fit(v.videoWidth, v.videoHeight);
        if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
        ctx.setTransform(-1, 0, 0, 1, w, 0);
        ctx.drawImage(v, 0, 0, w, h);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const g = guideOval(w, h);
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  /** 여러 장을 평균해 노이즈와 순간적인 밝기 변화를 줄입니다 */
  const capture = useCallback(async () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    setPhase('busy');
    const [w, h] = fit(v.videoWidth, v.videoHeight);
    const off = document.createElement('canvas');
    [off.width, off.height] = [w, h];
    const ctx = off.getContext('2d', { willReadFrequently: true })!;
    const sum = new Float32Array(w * h * 4);
    for (let n = 0; n < FRAMES; n++) {
      ctx.setTransform(-1, 0, 0, 1, w, 0);
      ctx.drawImage(v, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      for (let i = 0; i < d.length; i++) sum[i] += d[i];
      await new Promise((r) => setTimeout(r, 70));
    }
    stop();
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i++) data[i] = sum[i] / FRAMES;
    await finish(data, w, h);
  }, [finish, stop]);

  const upload = useCallback(async (file: File | undefined) => {
    if (!file) return;
    stop();
    setPhase('busy');
    try {
      const photo = await readPhoto(file);
      await finish(photo.data, photo.w, photo.h);
    } catch {
      setPhase(shot ? 'shot' : 'start');
      setNotice('사진을 읽지 못했어요. JPG나 PNG 사진으로 다시 올려 주세요.');
    }
  }, [finish, shot, stop]);

  /* ---------- 재기 ---------- */

  const result = useMemo(() => {
    if (!shot) return null;
    const m = measure(shot.data, shot.w, shot.h, shot.regions, white);
    if (!m) return null;
    const quality = checkQuality({ skin: m.rawSkin, corrected: m.skin, left: m.left, right: m.right, clipped: m.clipped, white: m.light?.kind ?? 'none', face: shot.face });
    const [a, b] = [hexToLin(own.hex), hexToLin(cand.hex)];
    if (!a || !b) return { m, quality, tone: toneOf(linToLab(m.skin)), applied: null, swatch: null, near: null };
    const base = mode === 'lip' ? m.lip : m.skin;
    return {
      m,
      quality,
      tone: toneOf(linToLab(m.skin)),
      applied: compareApplied(base, { color: a, kind: own.kind }, { color: b, kind: cand.kind }),
      swatch: compareHex(own.hex, cand.hex),
      near: mode === 'base' ? { own: skinDistance(m.skin, a), cand: skinDistance(m.skin, b) } : null,
    };
  }, [shot, white, own, cand, mode]);

  /** 사진 위에 두 색을 반반 올립니다. 화면과 저장용 그림이 함께 씁니다. */
  const paintColors = useCallback((ctx: CanvasRenderingContext2D, shot: Shot, midline: boolean) => {
    const { w, h, regions } = shot;
    ctx.putImageData(new ImageData(shot.data, w, h), 0, 0);
    // 제품 색도 사진과 같은 조명 아래에 있는 것처럼 보이게 합니다
    const light = result?.m.light;
    const relit = (hex: string) => {
      const lin = hexToLin(hex);
      if (!lin) return hex;
      if (!light) return css(lin);
      const y = light.kind === 'paper' ? PAPER : 0.2126729 * light.white[0] + 0.7151522 * light.white[1] + 0.072175 * light.white[2];
      return css(lin.map((v, i) => Math.min(1, (v * light.white[i]) / y)) as Lin);
    };
    if (mode === 'lip') {
      const lip = new Path2D();
      regions.lipPath.forEach(([x, y], i) => (i ? lip.lineTo(x, y) : lip.moveTo(x, y)));
      lip.closePath();
      const ys = regions.lipPath.map((p) => p[1]);
      const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
      for (const [side, ch] of [['left', own], ['right', cand]] as const) {
        ctx.save();
        ctx.clip(lip);
        ctx.beginPath();
        ctx.rect(side === 'left' ? 0 : regions.midX, 0, side === 'left' ? regions.midX : w - regions.midX, h);
        ctx.clip();
        ctx.fillStyle = relit(ch.hex);
        ctx.globalCompositeOperation = 'color';
        ctx.globalAlpha = OPACITY[ch.kind];
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = OPACITY[ch.kind] * 0.5;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      if (midline) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(regions.midX, top - (bottom - top) * 0.5);
        ctx.lineTo(regions.midX, bottom + (bottom - top) * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }, [mode, own, cand, result]);

  // 찍은 뒤: 사진 위에 두 색을 반반 올리고 잰 자리를 표시합니다
  useEffect(() => {
    if (phase !== 'shot' || !shot) return;
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    const { w, regions } = shot;
    paintColors(ctx, shot, true);
    const accent = getComputedStyle(c).getPropertyValue('--accent').trim() || '#b3324f';
    // 잰 자리. 맞추는 중에는 잡기 쉽게 흰 테두리를 두르고 입술 가운데에도 손잡이를 그립니다.
    const ring = (x: number, y: number, r: number) => {
      if (adjust) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    for (const r of [regions.left, regions.right, regions.forehead]) ring(r.x, r.y, adjust ? Math.max(r.r, w * 0.03) : r.r);
    if (adjust) ring(spotAt(regions, 'lips').x, spotAt(regions, 'lips').y, w * 0.022);
    // 키보드로 고른 표시
    if (adjust) {
      const a = spotAt(regions, active);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, w * 0.045, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [phase, shot, paintColors, adjust, active]);

  /** 화살표 키로 고른 표시를 옮깁니다. Shift를 함께 누르면 크게 옮깁니다. */
  const nudge = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (!d || !shot || !adjust) return;
    e.preventDefault();
    const step = shot.w * (e.shiftKey ? 0.03 : 0.008);
    const at = spotAt(shot.regions, active);
    setShot({ ...shot, regions: moveSpot(shot.regions, active, at.x + d[0] * step, at.y + d[1] * step, shot.w, shot.h) });
    setNotice(`${SPOT_LABEL[active]} 표시를 옮겼어요.`);
  };

  /** 입술 둘레만 잘라 결과 그림으로 저장합니다. 얼굴 전체는 담지 않습니다. */
  const saveLips = () => {
    if (!shot || !result?.applied) return;
    const full = document.createElement('canvas');
    [full.width, full.height] = [shot.w, shot.h];
    paintColors(full.getContext('2d')!, shot, true);
    const xs = shot.regions.lipPath.map((p) => p[0]);
    const ys = shot.regions.lipPath.map((p) => p[1]);
    const [lw, lh] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    const side = Math.min(shot.w, shot.h, Math.max(lw * 1.9, lh * 3.2));
    const sx = Math.min(shot.w - side, Math.max(0, shot.regions.midX - side / 2));
    const sy = Math.min(shot.h - side, Math.max(0, (Math.min(...ys) + Math.max(...ys)) / 2 - side / 2));
    const out = document.createElement('canvas');
    const [W, H, band] = [1080, 1350, 270];
    [out.width, out.height] = [W, H];
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(full, sx, sy, side, side, 0, 0, W, W);
    const font = (px: number, weight = 400) => `${weight} ${px}px 'Pretendard Variable', Pretendard, system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(22,22,22,0.72)';
    ctx.fillRect(0, W - 84, W, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(38, 600);
    ctx.textBaseline = 'middle';
    ctx.fillText('가진 색', 40, W - 42);
    ctx.textAlign = 'right';
    ctx.fillText('살 색', W - 40, W - 42);
    ctx.textAlign = 'left';
    ctx.fillStyle = result.applied.level === 'same' ? '#b3324f' : '#161616';
    ctx.font = font(76, 700);
    ctx.fillText(result.applied.level === 'same' ? '있는 것부터 쓰기' : result.applied.level === 'close' ? '비슷한 색이에요' : '다른 색이에요', 40, W + band * 0.36);
    ctx.fillStyle = '#6a6a68';
    ctx.font = font(36);
    ctx.fillText(`내 입술 위 색 차이 ${result.applied.deltaE} · 3보다 작으면 거의 같은 색`, 40, W + band * 0.72);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#161616';
    ctx.font = font(36, 700);
    ctx.fillText('한 겹', W - 40, W + band * 0.36);
    out.toBlob((blob) => {
      if (!blob) return setNotice('그림을 만들지 못했어요.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hangyeop-color.png';
      a.click();
      URL.revokeObjectURL(a.href);
      setNotice('입술 둘레만 잘라 그림으로 저장했어요. 얼굴 전체는 담지 않았어요.');
    }, 'image/png');
  };

  const at = (e: React.PointerEvent<HTMLCanvasElement>, s: Shot) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * s.w, ((e.clientY - box.top) / box.height) * s.h, s.w / box.width] as const;
  };
  /** 표시를 끌어서 잴 자리를 고칩니다 */
  const dragStart = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!shot || !adjust) return;
    const [x, y, k] = at(e, shot);
    const spot = hitSpot(shot.regions, x, y, 36 * k);
    if (!spot) return;
    drag.current = spot;
    setActive(spot);
    e.currentTarget.setPointerCapture(e.pointerId);
    setNotice(`${SPOT_LABEL[spot]} 표시를 옮기는 중이에요.`);
  };
  const dragMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const spot = drag.current;
    if (!spot || !shot) return;
    const [x, y] = at(e, shot);
    setShot({ ...shot, regions: moveSpot(shot.regions, spot, x, y, shot.w, shot.h) });
  };
  const dragEnd = () => {
    if (drag.current) setNotice('옮긴 자리로 다시 쟀어요.');
    drag.current = null;
  };

  /** 사진을 눌러 흰 종이나 제품 색을 집습니다 */
  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!shot) return;
    if (!pick) return dragStart(e);
    const [x, y] = at(e, shot);
    const lin = robustMean(pixelsIn(shot.data, shot.w, shot.h, { x, y, r: Math.max(4, shot.w * 0.012) }), 0.2);
    if (!lin) return;
    if (pick === 'white') {
      if (!isUsableWhite(lin)) return setNotice('누른 곳이 너무 어둡거나 하얗게 날아갔어요. 흰 종이의 다른 곳을 눌러 주세요.');
      setWhite(lin);
      setNotice('흰 종이를 기준으로 조명을 보정했어요.');
    } else {
      setOne(pick, { hex: css(correct(lin, result?.m.light ?? null)), label: '사진에서 집은 색', shade: undefined });
      setNotice('집은 색을 넣었어요.');
    }
    setPick(null);
  };

  const setOne = (who: 'own' | 'cand', patch: Partial<Choice>) =>
    setChoice((c) => ({ ...c, [mode]: { ...c[mode], [who]: { ...c[mode][who], ...patch } } }));

  /* ---------- 화면 ---------- */

  const row = (who: 'own' | 'cand', title: string) => {
    const ch = choice[mode][who];
    return (
      <fieldset className="tone-row">
        <legend>{title}</legend>
        <div className="tone-fields">
          {colored.length > 0 && (
            <label className="wide">
              <span>제품과 색</span>
              <select
                value=""
                onChange={(e) => {
                  const [id, code] = e.target.value.split('|');
                  const p = colored.find((x) => x.id === id);
                  const s = p?.shades.find((x) => x.code === code);
                  if (p && s) setOne(who, { hex: s.hex.toLowerCase(), label: `${p.name} ${s.code} ${s.name}`, shade: `${s.code} ${s.name}` });
                }}
              >
                <option value="">확인한 색상에서 고르기</option>
                {colored.flatMap((p) => p.shades.map((s) => <option key={`${p.id}|${s.code}`} value={`${p.id}|${s.code}`}>{`${p.name} · ${s.code} ${s.name}`}</option>))}
              </select>
            </label>
          )}
          <label>
            <span>색</span>
            <input type="color" value={ch.hex} onChange={(e) => setOne(who, { hex: e.target.value, label: '직접 고른 색', shade: undefined })} />
          </label>
          <label>
            <span>종류</span>
            <select value={ch.kind} onChange={(e) => setOne(who, { kind: e.target.value as Kind })}>
              {kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </label>
          {phase === 'shot' && (
            <button type="button" className="btn small" aria-pressed={pick === who} onClick={() => setPick(pick === who ? null : who)}>
              {pick === who ? '사진에서 색을 눌러 주세요' : '사진에서 집기'}
            </button>
          )}
          <p className="tone-of">{ch.label}, 톤은 {productToneText(productTone({ name: ch.shade, hex: ch.hex }, mode), mode)}</p>
        </div>
      </fieldset>
    );
  };

  const level = result?.applied?.level;
  const where = mode === 'lip' ? '내 입술 위' : '내 피부 위';
  return (
    <section className="tone" aria-label="내 얼굴에서 색 겹침 확인하기">
      <div className="tone-tabs" role="group" aria-label="견줄 종류">
        {(['base', 'lip'] as const).map((m) => (
          <button key={m} type="button" className="btn" aria-pressed={mode === m} onClick={() => { setMode(m); setPick(null); }}>
            {m === 'lip' ? '립' : '베이스'}
          </button>
        ))}
      </div>

      <div className="tone-grid">
        <div className="tone-stage">
          <canvas
            ref={canvas}
            className={pick ? 'picking' : adjust && phase === 'shot' ? 'adjusting' : undefined}
            hidden={phase === 'start'}
            onPointerDown={tap}
            onPointerMove={dragMove}
            onPointerUp={dragEnd}
            onPointerCancel={dragEnd}
            onKeyDown={nudge}
            tabIndex={adjust && phase === 'shot' ? 0 : undefined}
            role="img"
            aria-label={phase === 'shot' ? (mode === 'lip' ? '찍은 사진. 입술 왼쪽에 가진 색, 오른쪽에 살 색을 올렸어요.' : '찍은 사진. 동그라미가 피부색을 잰 자리예요.') : '카메라 화면. 점선 안에 얼굴을 맞춰 주세요.'}
          />
          {phase === 'start' && (
            <div className="tone-empty">
              <span className="tone-face" aria-hidden>
                <Image src="/landing/face.webp" alt="" width={1000} height={1000} sizes="260px" loading="eager" />
                <svg viewBox="0 0 1000 1000">
                  {(mode === 'base' ? [[510, 250], [345, 560], [677, 560]] : [[512, 708]]).map(([x, y]) => (
                    <circle key={x} cx={x} cy={y} r="46" />
                  ))}
                </svg>
              </span>
              <p>밝은 곳에서 정면으로 찍으면 {mode === 'base' ? '이마와 두 볼' : '입술'}의 색을 재요. 흰 종이를 함께 찍으면 더 정확해요.</p>
            </div>
          )}
          {phase === 'shot' && mode === 'lip' && (
            <p className="tone-sides" aria-hidden="true"><span>가진 색</span><span>살 색</span></p>
          )}
          <div className="tone-actions">
            {phase === 'live' ? (
              <button type="button" className="btn primary" onClick={capture}>찍기</button>
            ) : (
              <button type="button" className="btn primary" disabled={phase === 'busy'} onClick={openCamera}>
                {phase === 'busy' ? '재는 중이에요' : phase === 'shot' ? '다시 찍기' : '카메라 켜기'}
              </button>
            )}
            <label className="btn">
              사진 올리기
              <input type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {phase === 'shot' && (
              <button type="button" className="btn" aria-pressed={pick === 'white'} onClick={() => setPick(pick === 'white' ? null : 'white')}>
                {pick === 'white' ? '사진 속 흰 종이를 눌러 주세요' : white ? '흰 종이 다시 누르기' : '흰 종이가 있다면 눌러서 더 정확하게 (선택)'}
              </button>
            )}
          </div>
          {phase === 'shot' && shot && (
            <div className="tone-adjust">
              <button type="button" className="btn small" aria-pressed={adjust} onClick={() => { setAdjust(!adjust); setPick(null); }}>
                {adjust ? '위치 맞추기 끝' : '위치 맞추기'}
              </button>
              {adjust && (
                <>
                  <span className="tone-spots" role="group" aria-label="키보드로 옮길 표시">
                    {(['left', 'right', 'forehead', 'lips'] as const).map((sp) => (
                      <button key={sp} type="button" className="btn small" aria-pressed={active === sp} onClick={() => { setActive(sp); canvas.current?.focus(); }}>{SPOT_LABEL[sp]}</button>
                    ))}
                  </span>
                  <button type="button" className="btn small" aria-label="입술 표시 작게" onClick={() => setShot({ ...shot, regions: scaleLips(shot.regions, 0.9) })}>입술 작게</button>
                  <button type="button" className="btn small" aria-label="입술 표시 크게" onClick={() => setShot({ ...shot, regions: scaleLips(shot.regions, 1.1) })}>입술 크게</button>
                  <p>
                    {shot.by === 'mesh' ? '얼굴 위치를 자동으로 찾았어요.' : '얼굴 위치를 대략 잡았어요.'} 동그라미 세 개를 양 볼과 이마로, 가운데 작은 동그라미를 입술로 끌어서 옮길 수 있어요. 키보드로는 표시를 고른 뒤 화살표 키로 옮겨요. 옮기면
                    바로 다시 재요.
                  </p>
                </>
              )}
            </div>
          )}
          <p className="tone-status" role="status">{notice}</p>
        </div>

        <div className="tone-side">
          {row('own', '가진 색')}
          {row('cand', '살 색')}
          {colored.length > 0 && <p className="tone-note">제품 색은 브랜드 페이지의 화면 색에서 뽑은 참고색이에요. 실제 발색과 다를 수 있어요.</p>}
          {colored.length === 0 && (
            <p className="tone-note">제품별 색상값은 출처를 확인한 것부터 넣고 있어요. 지금은 색을 직접 고르거나, 제품을 사진에 함께 찍어 집어 주세요.</p>
          )}

          {phase === 'shot' && !result && <p className="tone-note" role="status">색을 잴 자리를 찾지 못했어요. 얼굴이 가운데 오도록 다시 찍어 주세요.</p>}
          {result && (
            <div className="tone-result" role="status">
              {result.applied ? (
                <>
                  <p className={level === 'same' ? 'tone-verdict use' : 'tone-verdict'}>
                    {level === 'same' ? '있는 것부터 쓰기' : level === 'close' ? '비슷한 색이에요' : '다른 색이에요'}
                  </p>
                  <p>{shadeSentence(result.applied)}</p>
                  <p className="tone-num">
                    {where}에서 색 차이 {result.applied.deltaE}
                    {result.swatch && ` (견본끼리는 ${result.swatch.deltaE})`}. 3보다 작으면 거의 같은 색으로 봐요.
                  </p>
                  {result.near && (
                    <p>
                      {result.near.own === result.near.cand ? '두 색 모두 내 피부색과 같은 만큼 떨어져 있어요.' : `${result.near.cand < result.near.own ? '살 색' : '가진 색'}이 내 피부색에 더 가까워요.`}
                      {` (가진 색 ${result.near.own}, 살 색 ${result.near.cand})`}
                    </p>
                  )}
                  {mode === 'lip' && (
                    <p className="tone-save">
                      <button type="button" className="btn small" onClick={saveLips}>입술만 잘라 결과 그림 저장</button>
                    </p>
                  )}
                  {level !== 'same' && <p>색이 달라도 쓰임은 겹칠 수 있어요. <a href="/vanity">쓰임이 겹치는지 확인하기</a></p>}
                </>
              ) : (
                <p>{shadeSentence(null)}</p>
              )}
              {mode === 'base' && fitProduct && (() => {
                const me = skinShade(result.tone, result.m.light?.kind === 'paper', anchor);
                const fits = fitShades(me, fitProduct.shades).slice(0, 3);
                return (
                  <div className="tone-fit">
                    <div className="tone-anchor">
                      <label>
                        <span>지금 쓰는 호수 (선택)</span>
                        <select
                          value={anchor.productId ? `p:${anchor.productId}|${anchor.label}` : anchor.ho ? `ho:${anchor.ho}` : ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (!v) return setAnchor({ undertone: anchor.undertone });
                            if (v.startsWith('ho:')) return setAnchor({ ho: Number(v.slice(3)), undertone: anchor.undertone, feel: anchor.feel });
                            const [id, code] = v.slice(2).split('|');
                            const read = anchorFromShade(code);
                            if (read) setAnchor({ ...read, feel: anchor.feel, productId: id, label: code });
                          }}
                        >
                          <option value="">모르겠어요</option>
                          <optgroup label="호수만 알아요">
                            {HO_STEPS.map((h) => <option key={h} value={`ho:${h}`}>{h}호</option>)}
                          </optgroup>
                          {list.map((p) => {
                            const codes = p.shades.filter((sh) => anchorFromShade(`${sh.code} ${sh.name}`));
                            return codes.length ? (
                              <optgroup key={p.id} label={p.name}>
                                {codes.map((sh) => <option key={sh.code} value={`p:${p.id}|${sh.code}`}>{sh.code}{sh.name && ` ${sh.name}`}</option>)}
                              </optgroup>
                            ) : null;
                          })}
                        </select>
                      </label>
                      <label>
                        <span>그 호수가 내 피부에</span>
                        <select value={anchor.feel ?? 'fit'} disabled={!anchor.ho} onChange={(e) => setAnchor({ ...anchor, feel: e.target.value as Feel })}>
                          {(['fit', 'bright', 'dark'] as const).map((f) => <option key={f} value={f}>{FEEL_LABEL[f]}</option>)}
                        </select>
                      </label>
                      <label>
                        <span>평소 고르는 톤 (선택)</span>
                        <select value={anchor.undertone ?? ''} onChange={(e) => setAnchor({ ...anchor, undertone: (e.target.value || undefined) as Undertone | undefined })}>
                          <option value="">사진으로 잰 톤 쓰기</option>
                          {(['cool', 'neutral', 'warm'] as const).map((u) => <option key={u} value={u}>{UNDERTONE_LABEL[u]}</option>)}
                        </select>
                      </label>
                    </div>
                    <p className="tone-me">
                      <b>{me.text} · {UNDERTONE_LABEL[me.undertone]}</b>
                      {me.basis === 'rough' && ' 평소 쓰는 호수를 고르거나 흰 종이로 재면 호수 하나로 좁혀져요.'}
                      {me.note && ` ${me.note}`}
                      {anchor.productId && anchor.productId !== fitProduct.id && ' 브랜드가 다르면 같은 호수라도 색이 조금 다를 수 있어요.'}
                    </p>
                    <label>
                      <span>내 피부에 맞는 호수 찾기</span>
                      <select value={fitProduct.id} onChange={(e) => setFitId(e.target.value)}>
                        {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </label>
                    {fits.length ? (
                      <ol>
                        {fits.map((f) => <li key={f.code}><b>{f.code}{f.name && ` ${f.name}`}</b> {f.why}</li>)}
                      </ol>
                    ) : (
                      <p>이 제품은 호수 이름에서 밝기를 읽을 수 없어요.</p>
                    )}
                    <p className="tone-num">
                      호수 이름에 적힌 밝기와 톤을 내 피부와 견줬어요. 색을 직접 견준 것은 아니에요.
                      {me.basis === 'rough' && ' 흰 종이 없이 잰 밝기는 어림값이라, 옆 호수도 함께 보세요.'}{' '}
                      <a href={fitProduct.url} target="_blank" rel="noopener">호수 출처: {fitProduct.source}{fitProduct.auto && ' (자동 수집)'}</a>
                    </p>
                  </div>
                );
              })()}
              <div className="tone-keep">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    const next = toSaved(skinShade(result.tone, result.m.light?.kind === 'paper', mode === 'base' ? anchor : {}), todayLocal());
                    setKept(writeSaved(next) ? next : null);
                    setNotice(readSaved() ? '잰 호수와 톤을 이 기기에 기억했어요. 사진은 남기지 않았어요.' : '이 브라우저에서는 기억해 둘 수 없어요.');
                  }}
                >
                  잰 호수를 이 기기에 기억하기
                </button>
                {kept && (
                  <p>
                    {savedSentence(kept)}{' '}
                    <button type="button" className="tone-link" onClick={() => { writeSaved(null); setKept(null); setNotice('기억해 둔 호수를 지웠어요.'); }}>지우기</button>
                  </p>
                )}
                <p><a href="/recommendBySkin">AI가 꼽은 립과 베이스를 얼굴에 발라 보기</a></p>
                <p><a href="/mirror">거울 보며 바르는 법 배우기</a></p>
              </div>
              <dl className="tone-tone">
                <div><dt>내 피부 밝기</dt><dd>{result.tone.depthLabel} · {skinShade(result.tone, result.m.light?.kind === 'paper', mode === 'base' ? anchor : {}).text}</dd></div>
                <div><dt>톤</dt><dd>{result.tone.undertoneLabel}</dd></div>
                <div><dt>조명 보정</dt><dd>{result.m.light?.kind === 'paper' ? '흰 종이 기준' : result.m.light?.from === 'eyes' ? '자동 (눈 흰자 기준)' : result.m.light ? '자동 (사진의 밝은 곳 기준)' : '하지 못함'}</dd></div>
                <div><dt>잰 값을 믿을 만한 정도</dt><dd>{CONFIDENCE_LABEL[result.quality.confidence]}</dd></div>
              </dl>
              <div className="tone-swatches" aria-hidden="true">
                <span style={{ background: css(result.m.skin) }} />피부
                <span style={{ background: css(result.m.lip) }} />입술
              </div>
              {result.quality.issues.length > 0 && (
                <ul className="tone-issues">
                  {result.quality.issues.map((i) => <li key={i}>{ISSUE_TEXT[i]}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
