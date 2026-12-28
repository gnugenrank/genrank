/** 얼굴 점 위에 바를 곳과 화살표를 그립니다. 카메라 영상 위에도, 얼굴 그림 위에도 같은 코드를 씁니다. */
import { BROWS, DRAWN_FACE, EYES, LIPS, MOUTH, MOVES, NOSE_LINE, OVAL, TAGS, ZONES, faceSize, spot, spots, type Move, type Pt, type Shape, type ZoneName } from './face';
import type { Area, Step } from './steps';

type Ctx = CanvasRenderingContext2D;
const INK = '#161616';
const PAPER = '#ffffff';
const ZONE = '#b3324f';
/** 화살표가 한 번 움직이는 시간(ms) */
const LOOP = 2400;

/** 점들을 지나는 부드러운 선 */
function curve(p: Pt[], closed = false): Pt[] {
  if (p.length < 3) return p;
  const n = p.length;
  const at = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const out: Pt[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}
function add(path: Path2D, p: Pt[], close: boolean) {
  p.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  if (close) path.closePath();
}
/** 구역 1, 2, 3의 색. 무늬도 민무늬, 빗금, 점으로 달라서 색을 못 봐도 나뉩니다. 제품 색이 아닙니다 */
const AREA = ['#b3324f', '#1f5fae', '#8a6400'];
const outline = (p: Pt[], close = true) => {
  const path = new Path2D();
  add(path, curve(p, close), close);
  return path;
};

function shapePath(pts: Pt[], s: Shape, w: number) {
  if ('line' in s) return outline(spots(pts, s.line), false);
  if ('ray' in s) {
    const [from, a, b] = s.ray.map((p) => spot(pts, p));
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const path = new Path2D();
    add(path, [from, [from[0] + ((b[0] - a[0]) / d) * s.reach * w, from[1] + ((b[1] - a[1]) / d) * s.reach * w]], false);
    return path;
  }
  if ('band' in s) return outline(spots(pts, s.band), false);
  const path = new Path2D();
  if ('spot' in s) {
    const [x, y] = spot(pts, s.spot);
    path.arc(x, y, s.r * w, 0, Math.PI * 2);
  } else for (const ring of [s.fill, ...(s.holes ?? [])]) add(path, s.edge ? spots(pts, ring) : curve(spots(pts, ring), true), true);
  return path;
}

function hatch(ctx: Ctx, w: number) {
  const n = Math.max(6, Math.round(w * 0.035));
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(255 255 255 / 0.55)';
  g.fillRect(0, 0, n, n);
  g.strokeStyle = ZONE;
  g.lineWidth = n * 0.3;
  g.beginPath();
  for (const d of [-n, 0, n]) {
    g.moveTo(d - 1, n + 1);
    g.lineTo(d + n + 1, -1);
  }
  g.stroke();
  return ctx.createPattern(c, 'repeat')!;
}

/** 구역 안쪽 무늬. 화면을 당겨도 굵기가 같도록 화면 픽셀 크기로 만들어 되돌려 놓습니다 */
const tiles = new Map<string, HTMLCanvasElement>();
function texture(ctx: Ctx, i: number, px: number) {
  if (i === 0) return AREA[0];
  const n = 20;
  let c = tiles.get(String(i));
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!;
    g.fillStyle = g.strokeStyle = AREA[i];
    if (i === 1) {
      g.lineWidth = 5;
      g.beginPath();
      for (const d of [-n, 0, n]) {
        g.moveTo(d - 2, n + 2);
        g.lineTo(d + n + 2, -2);
      }
      g.stroke();
    } else for (const [x, y] of [[5, 5], [15, 15]]) g.fill(new Path2D(`M${x - 3.5} ${y}a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0`));
    tiles.set(String(i), c);
  }
  const p = ctx.createPattern(c, 'repeat')!;
  p.setTransform(new DOMMatrix().scale(px * 0.4));
  return p;
}

/** px는 화면 1px이 그림에서 차지하는 크기입니다. 테두리와 번호는 얼굴이 멀어도 읽을 수 있게 화면 크기로 맞춥니다 */
function area(ctx: Ctx, pts: Pt[], zones: ZoneName[], i: number, w: number, px: number, faint: boolean) {
  for (const s of zones.flatMap((z): Shape[] => ZONES[z])) {
    const path = shapePath(pts, s, w);
    const ink = (style: string, width: number, alpha: number) => {
      ctx.globalAlpha = faint ? alpha * 0.45 : alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke(path);
    };
    if ('ray' in s) {
      if (faint) continue;
      ctx.setLineDash([5 * px, 5 * px]);
      ink(INK, 3.5 * px, 0.6);
      ink(PAPER, 2 * px, 1);
      ctx.setLineDash([]);
    } else if ('line' in s) {
      ink(PAPER, 6.5 * px, 0.95);
      ink(AREA[i], 3.5 * px, 1);
    } else {
      ctx.globalAlpha = faint ? 0.14 : i === 0 ? 0.38 : 0.6;
      ctx.fillStyle = texture(ctx, i, px);
      ctx.fill(path, 'evenodd');
      ink(PAPER, 4 * px, 0.95);
      ink(AREA[i], 2 * px, 1);
    }
  }
  ctx.globalAlpha = 1;
}
function tags(ctx: Ctx, pts: Pt[], zones: ZoneName[], i: number, px: number, mirrored: boolean) {
  const r = 10 * px;
  // 고개를 기울여도 번호가 구역 바깥쪽에 있도록 두 눈꼬리를 이은 선에 맞춥니다
  const [a, b] = [pts[33], pts[263]];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  for (const { at, to } of zones.flatMap((z) => TAGS[z] ?? [])) {
    const from = spot(pts, at);
    const far = 2.1 * r;
    const [x, y] = [from[0] + (to[0] * ux - to[1] * uy) * far, from[1] + (to[0] * uy + to[1] * ux) * far];
    if (to[0] || to[1]) line(ctx, [from, [x, y]], 1.5 * px);
    ctx.save();
    ctx.translate(x, y);
    // 거울 화면은 통째로 뒤집혀 있어서 글자만 다시 뒤집습니다
    if (mirrored) ctx.scale(-1, 1);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = AREA[i];
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3 * px;
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.font = `700 ${13 * px}px Pretendard, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), 0, px);
    ctx.restore();
  }
}

/** 어떤 피부색과 조명에서도 보이도록 검은 테두리를 두른 흰 선 */
function line(ctx: Ctx, p: Pt[], width: number, alpha = 1) {
  if (p.length < 2) return;
  const path = new Path2D();
  add(path, p, false);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = INK;
  ctx.lineWidth = width * 1.9;
  ctx.stroke(path);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = width;
  ctx.stroke(path);
  ctx.globalAlpha = 1;
}
function head(ctx: Ctx, [x, y]: Pt, angle: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, size * 0.85);
  ctx.lineTo(-size * 0.7, -size * 0.85);
  ctx.closePath();
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.35;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
/** 전체 길은 옅게, 지나온 길과 화살촉은 진하게 */
function arrow(ctx: Ctx, p: Pt[], go: number, w: number, thin = false) {
  const width = w * (thin ? 0.005 : 0.012);
  const len = [0];
  for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const total = len[len.length - 1];
  if (!total) return;
  const want = Math.max(total * 0.08, total * go);
  let i = 1;
  while (i < p.length - 1 && len[i] < want) i++;
  const k = (want - len[i - 1]) / (len[i] - len[i - 1] || 1);
  const tip: Pt = [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k];
  line(ctx, p, width, 0.4);
  line(ctx, [...p.slice(0, i), tip], width);
  head(ctx, tip, Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), w * (thin ? 0.014 : 0.034));
}

function move(ctx: Ctx, pts: Pt[], m: Move, go: number, w: number) {
  if (m.kind === 'path') {
    const p = spots(pts, m.at);
    return arrow(ctx, curve(p), go, w, m.thin);
  }
  if (m.kind === 'circle') {
    const [x, y] = spot(pts, m.at);
    const ring = Array.from({ length: 41 }, (_, i): Pt => {
      const a = -Math.PI / 2 + m.turn * (i / 40) * Math.PI * 1.7;
      return [x + Math.cos(a) * m.r * w, y + Math.sin(a) * m.r * w];
    });
    return arrow(ctx, ring, go, w);
  }
  if (m.kind === 'lash') {
    const [x, y] = spot(pts, m.from);
    const [a, b] = spot(pts, m.away);
    const d = Math.hypot(x - a, y - b) || 1;
    // 눈을 감아도 길이가 흔들리지 않게 방향만 씁니다
    return arrow(ctx, [[x, y], [x + ((x - a) / d) * w * 0.07, y + ((y - b) / d) * w * 0.07]], go, w, true);
  }
  const [x, y] = spot(pts, m.at);
  ctx.beginPath();
  ctx.arc(x, y, w * 0.022, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = w * 0.01;
  ctx.fill();
  ctx.stroke();
  for (let q = 0; q < 4; q++) {
    const a = Math.PI / 4 + (q * Math.PI) / 2;
    const r = w * (0.105 - 0.045 * go);
    head(ctx, [x + Math.cos(a) * r, y + Math.sin(a) * r], a + Math.PI, w * 0.024);
  }
}

export type Look = { step: Step; /** 움직임을 줄이면 null */ time: number | null; /** 화면 1px이 그림에서 차지하는 크기 */ px: number; mirrored?: boolean; /** 함께 옅게 보여 줄 앞 단계 구역 */ before?: Area[] };

export function drawGuide(ctx: Ctx, pts: Pt[], { step, time, px, mirrored = false, before = [] }: Look) {
  const w = faceSize(pts);
  // 끝까지 간 뒤 잠깐 머물고 다시 시작합니다
  const t = time === null ? 1 : Math.min(1, ((time % LOOP) / LOOP) * 1.35);
  const go = 1 - (1 - t) ** 2;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const s of (step.zones ?? []).flatMap((z): Shape[] => ZONES[z])) {
    const path = shapePath(pts, s, w);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = ZONE;
    ctx.fill(path, 'evenodd');
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = w * 0.006;
    ctx.setLineDash([w * 0.018, w * 0.018]);
    ctx.stroke(path);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  if (step.check) {
    const lines = hatch(ctx, w);
    for (const s of step.check.flatMap((z): Shape[] => ZONES[z])) {
      const path = shapePath(pts, s, w);
      if ('band' in s) {
        ctx.strokeStyle = lines;
        ctx.lineWidth = w * 0.07;
        ctx.stroke(path);
      } else {
        ctx.fillStyle = lines;
        ctx.fill(path);
      }
    }
  }
  for (const a of before) area(ctx, pts, a.zones, 0, w, px, true);
  step.areas?.forEach((a, i) => area(ctx, pts, a.zones, i, w, px, false));
  for (const m of step.moves.flatMap((name): Move[] => MOVES[name])) move(ctx, pts, m, go, w);
  step.areas?.forEach((a, i) => tags(ctx, pts, a.zones, i, px, mirrored));
  ctx.restore();
}

export const DRAWING = { width: 900, height: 900 };
const SCALE = 36;
const ZOOM = 1.9;
const DRAWN: Pt[] = DRAWN_FACE.map(([x, y]) => [DRAWING.width / 2 + x * SCALE, 445 + y * SCALE]);

/** 카메라 없이 볼 때의 얼굴 그림. 특정한 사람이 아닌 단순한 그림입니다 */
export function drawFace(ctx: Ctx, zoom?: Step['zoom']): Pt[] {
  const { width, height } = DRAWING;
  const mid = width / 2;
  const fill = (path: Path2D, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(path);
  };
  const oval = (x: number, y: number, rx: number, ry: number) => {
    const path = new Path2D();
    path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    return path;
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  // 눈과 입술은 작아서 그림을 크게 당겨 보여 줍니다. 이어서 그리는 안내도 같이 커집니다
  if (zoom) {
    const [, y] = DRAWN[zoom === 'eyes' ? 168 : 13];
    ctx.setTransform(ZOOM, 0, 0, ZOOM, mid * (1 - ZOOM), height / 2 - y * ZOOM);
  }
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  const skin = '#ecd3c4';
  fill(oval(mid, 385, 338, 345), '#4a3b38');
  const neck = new Path2D(`M${mid - 125} 640 V830 Q${mid - 140} 870 ${mid - 300} ${height} H${mid + 300} Q${mid + 140} 870 ${mid + 125} 830 V640 Z`);
  fill(neck, '#dfc1b0');
  for (const x of [-1, 1]) fill(oval(mid + x * 284, 475, 30, 62), '#dfc1b0');
  fill(outline(spots(DRAWN, OVAL)), skin);
  for (const b of BROWS) fill(outline(spots(DRAWN, b)), '#6b5650');
  for (const e of EYES) {
    const eye = outline(spots(DRAWN, e));
    fill(eye, '#ffffff');
    const p = spots(DRAWN, e);
    const x = p.reduce((s, q) => s + q[0], 0) / p.length;
    const y = p.reduce((s, q) => s + q[1], 0) / p.length;
    ctx.save();
    ctx.clip(eye);
    fill(oval(x, y, 17, 17), '#3a2c28');
    ctx.restore();
    ctx.strokeStyle = '#3a2c28';
    ctx.lineWidth = 5;
    ctx.stroke(outline(p.slice(0, 9), false));
  }
  ctx.strokeStyle = '#b98f7c';
  ctx.lineWidth = 5;
  ctx.stroke(outline(spots(DRAWN, NOSE_LINE), false));
  fill(outline(spots(DRAWN, LIPS)), '#cf9488');
  ctx.strokeStyle = '#8f5a50';
  ctx.lineWidth = 4;
  ctx.stroke(outline(spots(DRAWN, MOUTH)));
  ctx.restore();
  return DRAWN;
}
