/**
 * 심사 기준을 자동으로 확인하는 하네스. 고칠 때마다 돌립니다.
 *
 *   npm run harness                       타입, 테스트, 키, 빌드 → 서버를 띄워 화면까지 확인
 *   npm run harness -- --no-build         이미 만든 빌드로 화면만 확인
 *   HARNESS_BASE=https://... npm run harness -- --no-build    배포된 사이트 확인
 *
 * 새로움, 놀라움, 디자인의 완성도는 숫자로 잴 수 없어서 넣지 않았습니다. 대신 휴대폰과 PC 화면을 .harness/에 찍어 두니 직접 봅니다.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, '.harness');
const REMOTE = process.env.HARNESS_BASE;
const BASE = REMOTE ?? 'http://localhost:3117';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9391;
const BUILD = !process.argv.includes('--no-build');
mkdirSync(OUT, { recursive: true });

const z = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = [];
const metrics = {};
const check = (group, name, ok, note = '') => rows.push({ group, name, ok: !!ok, note: String(note) });
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const run = (args) =>
  new Promise((done) => {
    const p = spawn(process.execPath, args, { cwd: ROOT });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ code, out }));
  });
const kids = [];
const finish = (code) => {
  for (const k of kids) k.kill();
  process.exit(code);
};
const guard = setTimeout(() => {
  console.log('시간 초과. 지금까지:', rows.filter((r) => !r.ok));
  finish(2);
}, 170000);

/* ---------- 1. 코드 ---------- */
if (BUILD) {
  const bin = (p) => join(ROOT, 'node_modules', p);
  const jobs = [
    ['빌드', [bin('next/dist/bin/next'), 'build']],
    ...readdirSync(join(ROOT, 'tests')).map((t) => [`테스트 ${t.replace('.test.ts', '')}`, [bin('tsx/dist/cli.mjs'), `tests/${t}`]]),
  ];
  // 빌드가 타입 검사를 함께 합니다. 나머지는 네 개씩 나란히 돌립니다.
  const next = jobs[Symbol.iterator]();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const [name, args] of next) {
      const r = await run(args);
      check('코드', name, r.code === 0, r.code ? r.out.trim().split('\n').slice(-4).join(' | ') : '');
    }
  }));
  // 만들어진 빌드까지 봐야 하므로 빌드 다음에 합니다
  const again = await run(['scripts/check-no-key.mjs']);
  check('코드', '저장소와 빌드 결과에 API 키 없음', again.code === 0, again.code ? again.out.slice(-200) : '');
}

const broken = rows.filter((r) => !r.ok);
if (broken.some((r) => r.name === '빌드')) {
  console.log('빌드가 실패해 화면은 확인하지 못했습니다.');
  for (const r of broken) console.log(`  X ${r.name}: ${r.note}`);
  finish(1);
}

/* ---------- 2. 숫자: 원본 답변에서 따로 다시 셈 ---------- */
const stay = json('data/stay.json');
const weekly = json('data/weekly.json');
const mean = (f) => { const q = Object.values(weekly.questions); return Math.round(q.reduce((n, x) => n + f(x), 0) / q.length); };
const [many, few] = [mean((q) => q.total), mean((q) => q.every.length)];
const catalog = json('data/catalog.json');
const pct = (r) => Math.round((100 * r.stayed) / r.from);
{
  const cache = join(ROOT, 'data/.cache');
  const have = stay.weeks.every((w) => existsSync(join(cache, w)));
  if (have) {
    // scripts/history.ts를 쓰지 않고, 이름도 합치지 않은 원래 id로 셉니다. 결론(순서와 절반 미만)이 같아야 합니다.
    const weeks = stay.weeks.map((w) => {
      const out = {};
      for (const slug of Object.keys(stay.products)) {
        const r = JSON.parse(readFileSync(join(cache, w, `q-${slug}.json`), 'utf8'));
        if (!r?.responses) continue;
        const byAi = new Map();
        for (const a of r.responses) if (a.status === 'ok' && stay.models.includes(a.model_id)) byAi.set(a.model_id, new Set(a.entities.map((e) => e.id)));
        out[slug] = byAi;
      }
      return out;
    });
    const n = [[0, 0], [0, 0], [0, 0]];
    for (let i = 0; i + 1 < weeks.length; i++)
      for (const [slug, a] of Object.entries(weeks[i])) {
        const b = weeks[i + 1][slug];
        if (!b) continue;
        const ais = [...a.keys()].filter((m) => b.has(m));
        for (const id of new Set(ais.flatMap((m) => [...a.get(m)]))) {
          const k = Math.min(ais.filter((m) => a.get(m).has(id)).length, 3) - 1;
          n[k][0]++;
          if (ais.some((m) => b.get(m).has(id))) n[k][1]++;
        }
      }
    const raw = n.map(([f, s]) => Math.round((100 * s) / f));
    check('숫자', '원본에서 따로 세어도 같은 결론', raw[0] < 50 && raw[0] < raw[1] && raw[1] < raw[2] && raw.every((p, i) => Math.abs(p - pct(stay.next[i])) <= 5), `화면 ${stay.next.map(pct).join('/')}%, 따로 센 값 ${raw.join('/')}%`);
    // 8주 동안 나온 제품: 이름을 합치지 않은 id로 세면 전체는 더 많고 매주 나온 것은 더 적어야, 화면의 수가 부풀린 것이 아닙니다
    const ids = Object.keys(stay.products).map((slug) => {
      const per = weeks.map((w) => new Set([...(w[slug]?.values() ?? [])].flatMap((x) => [...x])));
      const all = new Set(per.flatMap((x) => [...x]));
      return [all.size, [...all].filter((i) => per.every((x) => x.has(i))).length];
    });
    const [idMany, idFew] = [0, 1].map((k) => ids.reduce((n, x) => n + x[k], 0) / ids.length);
    check('숫자', '8주 동안 나온 제품 수를 부풀리지 않음', idMany >= many && idFew <= few + 0.5 && many > few * 10, `화면 ${many}개 중 ${few}개, 이름을 합치지 않으면 ${idMany.toFixed(1)}개 중 ${idFew.toFixed(1)}개`);
  } else check('숫자', '원본에서 따로 세기', true, '원본 캐시가 없어 건너뜀 (npm run sync 필요)');
}

/* '샀더라면' 숫자: lib/followed.ts를 쓰지 않고, 이름이 완전히 같을 때만 같은 제품으로 다시 셉니다 */
const only = json('data/only.json');
const ownSaid = json('data/own.json');
const followed = json('data/followed.json');
{
  const k = (x) => x.toLowerCase().replace(/\s+/g, '');
  const n = followed.runs.map((r) => {
    const have = new Set();
    for (const f of r.first) if (f.length && !f.some((x) => have.has(k(x)))) have.add(k(f[0]));
    return have.size;
  });
  const three = n.filter((x) => x >= 3).length / n.length;
  check('숫자', '샀더라면: 엄격하게 세어도 절반 넘게 3개 이상', followed.weeks.at(-1) === catalog.weekStart && three > 0.5, `${n.length}가지 중 ${n.filter((x) => x >= 3).length}가지`);
}

/* 디자인 규칙: DESIGN.md에 적은 것이 코드에서도 지켜지는지 */
{
  const css = read('app/globals.css') + read('app/landing.css');
  const free = [...css.matchAll(/font-size: (?!var\(--t-)([^;]+);/g)].map((m) => m[1]).filter((x) => !x.includes('cqw'));
  check('디자인', '글자 크기는 정한 단계만 (예외 2개까지)', free.length <= 2, free.join(', '));
  const design = read('DESIGN.md');
  const off = ['--ink', '--muted', '--accent', '--coat-1'].filter((n) => { const v = [...css.matchAll(new RegExp(`${n}: (#\\w+);`, 'g'))].slice(0, 2).map((m) => m[1]); return v.length < 2 || !v.every((x) => design.includes(x)); });
  check('디자인', 'DESIGN.md의 색이 코드와 같음', !off.length, off.join(', '));
  check('디자인', '흐린 유리 효과 없음', !css.includes('backdrop-filter'));
}

/* ---------- 3. README: 심사 AI가 앞부분만 읽어도 보이는지 ---------- */
{
  const head = read('README.md').slice(0, 5000);
  for (const [name, re] of [['질문 API 경로', /questions\/results/], ['순위 API 경로', /categories\/[^\s]*rankings/], ['측정 주 API 경로', /api\/v2\/runs/], ['실행 방법', /npm run dev/], ['새 주 갱신', /sync\.yml|npm run sync/], ['오류와 빈 결과', /다시 불러오기/], ['오류 화면 그림', /states\.png/], ['다시 올 이유', /지난주와 답이 달라/], ['새 사실', /있는 것부터 쓰/]])
    check('README', `앞 5,000자에 ${name}`, re.test(head));
  const files = [...read('README.md').matchAll(/`((?:lib|components|app|scripts|data|docs|\.github)\/[\w./-]+\.\w+)`/g)].map((m) => m[1]);
  const gone = [...new Set(files)].filter((f) => !existsSync(join(ROOT, f)));
  check('README', '적힌 파일이 모두 있음', !gone.length, gone.join(', '));
  const same = await run([join(ROOT, 'node_modules/tsx/dist/cli.mjs'), 'scripts/readme.ts', '--check']);
  check('README', '숫자가 이번 주 데이터와 같음', same.code === 0, same.code ? same.out.trim() : '');
  const map = await run(['-e', "process.stdout.write(require('fs').readFileSync('app/sitemap.ts','utf8'))"]);
  check('README', 'sitemap에 거울 페이지가 있음', ['/layers', '/recommendBySkin'].every((x) => map.out.includes(`'${x}'`)));
}

/* ---------- 4. 첫 HTML (자바스크립트 없이) ---------- */
if (!REMOTE) {
  kids.push(spawn(process.execPath, [join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', '3117'], { cwd: ROOT, stdio: 'ignore' }));
  for (let i = 0; i < 80; i++) if (await fetch(BASE).then((r) => r.ok, () => false)) break; else await z(250);
}
const weekText = (() => { const [, m, d] = catalog.weekStart.split('-').map(Number); return `${m}월 ${d}일 주 측정`; })();
const meta = [];
for (const path of ['/', '/found', '/layers', '/recommendBySkin', '/vanity', '/c/sun', '/q/sunscreens-sensitive-skin-ko', '/if/beauty-moisturizer-best-general-3']) {
  const res = await fetch(BASE + path);
  const html = await res.text();
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
  const tag = (re) => re.exec(html)?.[1];
  meta.push([tag(/<title>([^<]*)/), tag(/<meta name="description" content="([^"]*)/), tag(/<meta property="og:image" content="([^"]*)/)]);
  check('첫 HTML', `${path} 열리고 색인 가능`, res.ok && !/noindex/i.test(html) && !/noindex/i.test(res.headers.get('x-robots-tag') ?? ''), res.status);
  check('첫 HTML', `${path} 측정 주와 GenRank 링크`, text.includes(weekText) && /href="https:\/\/www\.genrank\.com\//.test(html));
  const banned = text.match(/AI 기반|한눈에|인사이트|스마트한|효과가 있|보장/g);
  check('첫 HTML', `${path} 빈말 없음`, !banned, banned?.join(', '));
  if (path === '/vanity') check('첫 HTML', '/vanity 판정 예시와 다음 할 일', text.includes('있는 것부터 쓰기') && text.includes('다시 볼 날'));
  if (path === '/') {
    // 심사위원은 자바스크립트 없이 읽기도 합니다. 핵심 판정과 다음 할 일은 첫 화면의 첫 HTML에 있어야 합니다
    const ask = /<div class="ask"[^>]*>[\s\S]*?<p class="ask-src">[\s\S]*?<\/p>/.exec(html)?.[0] ?? '';
    check('첫 HTML', '/ 판정, 근거, 다음 할 일, GenRank 질문 링크', ['있는 것부터 쓰기', '두 제품을 함께 꼽았어요', '내 제품으로 확인하기', '다 썼다면?', '예시', 'genrank.com/'].every((x) => ask.includes(x)));
    check('첫 HTML', '/ 얼굴에 쌓은 두께가 있고 화장 거울로 이어짐', /href="\/recommendBySkin/.test(html) && /약 \d+mm/.test(text));
    check('첫 HTML', '/ 핵심 기능 네 가지로 가는 링크', ['/layers', '/recommendBySkin', '/mirror', '/tone'].every((x) => new RegExp(`class="can-list".*href="${x}["#]`).test(html)));
    check('첫 HTML', '/ 발견 하나와 나머지로 가는 링크', text.includes('하나만 고르면') && html.includes('href="/found"'));
    check('첫 HTML', '/ 제목 아래 새 발견이 자료와 같음', text.includes(`AI 답 ${ownSaid.answers.toLocaleString('en-US')}편에 “있는 것부터 쓰세요”는`) && html.includes('href="/found#own"'));
    check('첫 HTML', '/ 판정에 두 통의 두께', /50ml 두 통이면 얼굴에\s*약 \d+mm/.test(text));
    check('첫 HTML', '/ 구역은 넷 이하', (html.match(/<h[12][ >]/g) ?? []).length <= 4, (html.match(/<h[12][ >]/g) ?? []).length);
    check('첫 HTML', '/ 샀더라면 결과와 한계', /8주 동안 매번 샀다면/.test(text) && text.includes('실제 구매 기록이 아니라') && /평균 \d\.\d개/.test(text));
  }
  if (path === '/found') {
    check('첫 HTML', '/found "있는 것부터 쓰라"를 센 결과와 원문', [...ownSaid.near, ...ownSaid.stock].every((x) => text.includes(x.q.replace(/\s+/g, ' '))));
    check('첫 HTML', '/found "하나만 고르면" 발견이 자료와 같음', text.includes(`답 ${only.answers}편 가운데 ${only.said}편`) && only.questions[0].picks.every((x) => text.includes(x.name)));
    check('첫 HTML', '/found 판정과 다음 할 일', text.includes('있는 것부터 쓰기') && text.includes('다시 볼 날'));
    check('첫 HTML', '/found 8주 동안 나온 제품 수', text.includes(`평균 ${many}개, 매주 나온 건 ${few}개`));
    check('첫 HTML', '/found 지난주와 달라진 답', !weekly.changes.length || (text.includes('지난주와 답이 달라졌어요') && weekly.changes.every((c) => text.includes(catalog.products[c.itemId].name) && html.includes(`/q/${c.slug}"`))));
    check('첫 HTML', '/found 발견의 숫자가 자료와 같음', stay.next.every((r) => text.includes(`${pct(r)}%`) && text.includes(`${r.from.toLocaleString()}번 중 ${r.stayed.toLocaleString()}번`)));
  }
}
check('첫 HTML', '페이지마다 제목, 설명, 공유 그림이 다름', [0, 1, 2].every((i) => meta.every((m) => m[i]) && new Set(meta.map((m) => m[i])).size === meta.length), JSON.stringify([0, 1, 2].map((i) => new Set(meta.map((m) => m[i])).size)));

/* ---------- 5. 진짜 브라우저 ---------- */
rmSync(join(OUT, 'profile'), { recursive: true, force: true });
kids.push(spawn(CHROME, ['--headless=new', '--use-angle=d3d11', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(OUT, 'profile')}`, 'about:blank'], { stdio: 'ignore' }));
let v;
for (let i = 0; i < 60 && !v; i++) try { v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await z(250); }
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const wait = new Map();
const listeners = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else listeners.forEach((f) => f(m)); };
const send = (method, params = {}, sessionId) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(`${method}: ${m.error.message}`)) : r(m.result))); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

async function page(path, { width = 390, height = 844, storage = {}, dark = false, before } = {}) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const c = (m, p) => send(m, p, sessionId);
  const errors = [];
  listeners.push((m) => m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown' && errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 200)));
  await c('Runtime.enable');
  await c('Page.enable');
  await c('Network.enable');
  await c('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: width < 768 });
  await c('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await c('Page.addScriptToEvaluateOnNewDocument', { source: Object.entries(storage).map(([k, x]) => `if(!localStorage.getItem('${k}'))localStorage.setItem('${k}',${JSON.stringify(JSON.stringify(x))})`).join(';') });
  await before?.(c, (f) => listeners.push((m) => m.sessionId === sessionId && f(m)));
  const ev = async (x) => { const r = await c('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const until = async (x, ms = 12000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ev(x).catch(() => false)) return true; await z(80); } return false; };
  let taps = 0;
  /** 보이는 글자로 버튼이나 링크를 찾아 진짜로 누릅니다 */
  const tap = async (label, scope = 'main, .panel, body') => {
    const at = `(()=>{const e=[...document.querySelector(${JSON.stringify(scope)}).querySelectorAll('button,a,summary')].find(e=>(e.getAttribute('aria-label')??'').includes(${JSON.stringify(label)})||e.textContent.includes(${JSON.stringify(label)}));if(!e||e.disabled)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`;
    if (!(await until(`!!${at}`))) throw new Error(`버튼이 없음: ${label}`);
    await z(60);
    const [x, y] = await ev(at);
    for (const type of ['mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    taps++;
    await z(120);
  };
  const shot = async (name, full = false) => {
    if (full) {
      await ev("(async()=>{for(const i of document.images)i.loading='eager';await Promise.all([...document.images].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000)})))})()");
      const empty = await ev("[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src.slice(-60)).join()");
      check('화면', `${name} 빈 그림 없음`, !empty, empty);
    }
    const h = full ? await ev('document.documentElement.scrollHeight') : height;
    const { data } = await c('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, clip: full ? { x: 0, y: 0, width, height: h, scale: 1 } : undefined });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
  };
  await c('Page.navigate', { url: BASE + path });
  await until("document.readyState==='complete'");
  await z(500);
  return { c, ev, until, tap, shot, errors, taps: () => taps, close: () => send('Target.disposeBrowserContext', { browserContextId }) };
}
const flow = async (name, fn) => { try { await fn(); } catch (e) { check('눌러 보기', name, false, e.message); } };
const TEXT = 'document.body.innerText';

const day = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const q0 = catalog.questions['sunscreens-sensitive-skin-ko'];
const [A, B] = q0.items.slice(0, 2).map((i) => catalog.products[i.productId]);
const own = (openedAt) => ({ productId: A.id, name: A.name, category: A.category, status: 'own', savedAt: '2026-10-01', openedAt });

await Promise.all([
  flow('처음 온 사람: 고르기 → 판정 → 날 정하기 → 저장', async () => {
    const p = await page('/');
    const next = await p.ev("Math.round(document.querySelector('.ask-next').getBoundingClientRect().bottom)");
    metrics['첫 화면 판정 버튼 아래쪽'] = next;
    check('첫 화면', '390px에서 제목, 판정, 다음 할 일이 844px 안', next <= 844, `${next}px`);
    const doors = await p.ev("Math.round(document.querySelector('.can-list').getBoundingClientRect().bottom)");
    metrics['첫 화면 네 기능 아래쪽'] = doors;
    check('첫 화면', '390px에서 핵심 기능 네 가지가 844px 안', doors <= 844, `${doors}px`);
    await p.shot('m-first');
    const mm = () => p.ev("+document.querySelector('.hold .fol-n b').textContent");
    const said = () => p.ev("document.querySelector('.ask-title').firstChild.textContent");
    const nextAt = () => p.ev("Math.round(document.querySelector('.ask-next').getBoundingClientRect().top)");
    const two = [await said(), await nextAt()];
    await p.tap('다 썼다면?', '.ask');
    const one = [await said(), await nextAt()];
    check('눌러 보기', '다 썼다면?을 누르면 답이 바뀌고 버튼은 제자리에 있음', two[0] === '있는 것부터 쓰기' && one[0] === '사도 돼요' && one[1] === two[1], JSON.stringify([two, one]));
    await p.shot('m-ask-buy');
    await p.tap('아직 있어요', '.ask');
    const pick = (i, id) => p.ev(`(()=>{const e=document.querySelectorAll('.ask select')[${i}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(id)});e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    const kept = await p.ev("[...document.querySelectorAll('.ask select')].map(e=>e.value)");
    const lip = await p.ev("document.querySelectorAll('.ask select')[0].querySelector('optgroup[label=\"립\"] option')?.value ?? null");
    await pick(0, lip);
    await z(150);
    check('눌러 보기', '제품을 바꿔도 쌓이는 얼굴은 맨 얼굴 그대로임', (await mm()) === 0, `${await mm()}mm`);
    check('눌러 보기', '사려는 것을 바꾸면 가진 것도 같은 종류로 바뀌고 답이 나옴', lip && !!(await said()) && (await p.ev("document.querySelectorAll('.ask select')[1].value")) !== kept[1], lip);
    await pick(0, kept[0]);
    await z(100);
    await pick(1, '#none');
    await z(100);
    check('눌러 보기', '집에 없다고 답하면 사도 돼요', (await said()) === '사도 돼요', await said());
    // docs/SUBMISSION.md의 '써 보는 순서'에 적은 제품을 고릅니다
    const chosen = /'사려는 것'을 '([^']+)'/.exec(read('docs/SUBMISSION.md'))?.[1];
    const choose = async (name) => pick(0, await p.ev(`[...document.querySelectorAll('.ask select')[0].options].find(o=>o.textContent===${JSON.stringify(name)})?.value`));
    await choose(chosen);
    await z(100);
    const none = () => p.ev("document.querySelectorAll('.ask select')[1].value");
    check('눌러 보기', '집에 없다는 답은 같은 종류의 다른 제품으로 바꿔도 남음', (await none()) === '#none', await none());
    await p.c('Page.reload');
    check('눌러 보기', '집에 없다는 답은 새로고침해도 남음', await p.until("document.querySelectorAll('.ask select')[1]?.value==='#none'"));
    await p.ev('sessionStorage.clear()');
    await p.c('Page.reload');
    await p.until("document.querySelectorAll('.ask select')[0]?.options.length>5");
    await p.tap('내 제품으로 확인하기', '.ask');
    check('눌러 보기', '예시일 때 주 버튼은 검색으로 이어짐', await p.until("document.activeElement?.type==='search'"));
    // 집에 있는 것을 찾을 때는 지금 고른 종류만 나와, 사려는 것이 바뀌지 않습니다
    await pick(1, '#find');
    await z(200);
    await p.c('Input.insertText', { text: '토리든' });
    const sorts = await p.ev("[...new Set([...document.querySelectorAll('.chk-results small')].map(e=>e.textContent))].join()");
    check('눌러 보기', '집에 있는 크림을 찾으면 크림만 나옴', sorts === '크림', sorts);
    await p.c('Page.reload');
    await p.until("document.querySelectorAll('.ask select')[0]?.options.length>5");
    await choose(chosen);
    await z(150);
    await p.tap('다 쓸 때쯤 다시 보기', '.ask');
    check('눌러 보기', '고른 짝 그대로 판정과 날 정하기가 열림', await p.until("!!document.querySelector('.chk-verdict .chk-title')&&!!document.querySelector('.later fieldset')"));
    const savedNow = () => p.ev("localStorage.getItem('vanity.saved.v1')??'[]'");
    check('눌러 보기', '날짜를 저장하기 전에는 예시 제품이 화장대에 들어가지 않음', (await savedNow()) === '[]', await savedNow());
    const primary = await p.ev("document.querySelectorAll('.chk-verdict .btn.primary').length");
    check('눌러 보기', '판정마다 주 버튼 하나', primary === 1, `${primary}개`);
    await p.shot('m-verdict');
    await p.tap('한두 달 전');
    await p.tap('절반쯤');
    check('눌러 보기', '다 쓸 무렵을 알려 줌', await p.until(`${TEXT}.includes('쯤 다 써요')`));
    await p.shot('m-plan');
    await p.tap('로 저장');
    check('눌러 보기', '저장하고 달력까지 이어짐', await p.until(`${TEXT}.includes('에 다시 볼게요')&&!!document.querySelector('a[href*="calendar.google.com"]')`));
    metrics['저장까지 누른 수'] = p.taps() - 2;
    const put = JSON.parse(await savedNow());
    await p.tap('되돌리기', '.chk-verdict');
    check('눌러 보기', '저장하면 화장대에 넣고, 되돌리면 모두 빠짐', put.some((s) => s.status === 'own') && (await p.until("(localStorage.getItem('vanity.saved.v1')??'[]')==='[]'")), put.length);
    await p.tap('다 쓸 때쯤 다시 보기', '.chk-verdict');
    await p.tap('로 저장');
    await p.until("!!document.querySelector('.later.saved')");
    await p.shot('m-saved');
    check('눌러 보기', '저장한 뒤 확인 문구가 보임', await p.until("(()=>{const r=document.querySelector('.later.saved')?.getBoundingClientRect();return r&&r.top>=0&&r.top<innerHeight-60})()"));
    await p.c('Page.reload');
    await z(800);
    await p.ev('scrollTo(0,0)');
    const again = await p.ev("document.querySelector('.ask-next .btn').textContent");
    check('눌러 보기', '이미 미룬 짝은 정해 둔 날짜를 보여 줌', again.endsWith('에 다시 보기'), again);
    check('눌러 보기', '다시 와도 맨 위에 남아 있음', await p.until("document.querySelector('.chk')?.firstElementChild?.classList.contains('chk-waiting')"));
    await p.shot('m-return');
    check('눌러 보기', '화면 오류 없음', !p.errors.length, p.errors[0]);
    await p.close();
  }),
  flow('샀더라면: 누르고 있기 → 가진 것 누르기 → 판정 → 확인으로 이어짐', async () => {
    const p = await page('/');
    await p.ev("document.querySelector('.hold-go').scrollIntoView({block:'end',behavior:'instant'})");
    const at = await p.ev("(()=>{const b=q=>Math.round(document.querySelector(q).getBoundingClientRect().bottom);const r=document.querySelector('.hold-go').getBoundingClientRect();return {go:b('.hold-go'),x:r.x+r.width/2,y:r.y+r.height/2}})()");
    const mm = () => p.ev("+document.querySelector('.hold .fol-n b').textContent");
    const mouse = (type) => p.c('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
    const zero = await mm();
    await mouse('mousePressed');
    await z(900);
    await mouse('mouseReleased');
    const mid = await mm();
    await z(700);
    check('눌러 보기', '누르는 동안만 쌓이고 떼면 멈춤', zero === 0 && mid > zero && mid === (await mm()), `${zero} → ${mid}mm`);
    await mouse('mousePressed');
    const full = await p.until("!!document.querySelector('.hold-own')");
    await mouse('mouseReleased');
    const cream = await p.ev("document.querySelectorAll('.hold-own li').length");
    check('눌러 보기', '다 지나면 두께가 따로 센 값과 같음', full && (await mm()) === Math.round((cream * 500) / json('data/face.json').faceCm2), `${cream}통 ${await mm()}mm`);
    await p.shot('m-hold');
    await p.c('Page.reload');
    await p.until("!!document.querySelector('.hold-go')");
    await z(500);
    if (weekly.changes.length) {
      await p.c('Page.navigate', { url: `${BASE}/found` });
      await p.until("!!document.querySelector('#changed')");
      await z(500);
      await p.tap('이 제품 확인하기', '#changed');
      check('눌러 보기', '달라진 답에서 확인으로 이어짐', await p.until(`document.querySelector('.l-check .chk-item')?.textContent.includes(${JSON.stringify(catalog.products[weekly.changes[0].itemId].name)})`));
      await p.c('Page.navigate', { url: `${BASE}/` });
      await z(300);
      await p.c('Page.reload');
      await p.until("!!document.querySelector('.hold-go')");
      await z(500);
    }
    // 화면 읽기 프로그램처럼 한 번 누르면 끝까지 갑니다
    await p.ev("document.querySelector('.hold-go').click()");
    await p.until("!!document.querySelector('.hold-own li button')");
    // docs/SUBMISSION.md의 '써 보는 순서'에 적은 제품을 그대로 누릅니다
    const named = /집에 있는 게 있나요\?'에서 '([^']+)'/.exec(read('docs/SUBMISSION.md'))?.[1];
    await p.tap(named, '.hold-own');
    check('제출 설명', '적힌 제품을 누르면 판정이 열림', await p.until("!!document.querySelector('.fol-answer .fol-verdict')"), named);
    const bar = await p.ev(`(()=>{const a=document.querySelector('.fol-answer .coats');if(!a)return null;const w=a.querySelector('.coats-area').clientWidth,o=a.querySelector('.own').getBoundingClientRect(),n=a.querySelector('.new').getBoundingClientRect();return {over:(o.right-n.left)/w,both:+getComputedStyle(a).getPropertyValue('--both')/+getComputedStyle(a).getPropertyValue('--total')}})()`);
    check('디자인', '겹친 폭이 둘 다 꼽은 AI 수와 같음', bar && Math.abs(bar.over - bar.both) < 0.02, JSON.stringify(bar));
    await z(300);
    await p.shot('m-pile-open');
    await p.tap('이거 있어요', '.fol-answer');
    check('눌러 보기', '사기 전 확인으로 이어짐', await p.until("!!document.querySelector('.l-check .chk-verdict .chk-title')"));
    await z(300);
    await p.shot('m-pile-check');
    await p.tap('다 쓸 때쯤 다시 보기', '.l-check');
    await p.tap('한두 달 전', '.later');
    await p.tap('절반쯤', '.later');
    await p.until(`${TEXT}.includes('쯤 다 써요')`);
    await p.shot('m-pile-plan');
    await p.tap('로 저장', '.later');
    await p.until("!!document.querySelector('.later.saved')");
    await p.c('Page.reload');
    await z(800);
    await p.ev('scrollTo(0,0)');
    check('제출 설명', '저장하고 다시 오면 맨 위에 있음', await p.until("!!document.querySelector('.chk-waiting')"));
    await p.shot('m-pile-return');
    check('눌러 보기', '샀더라면 화면 오류 없음', !p.errors.length, p.errors[0]);
    await p.close();
  }),
  // 질문마다 주소가 달라 (/if/{질문}) 셋으로 나눠 함께 엽니다
  ...[0, 1, 2].map((part) => flow(`모든 질문과 AI를 골라도 깨지지 않음 ${part + 1}/3`, async () => {
    const slugs = [...new Set(followed.runs.map((r) => r.slug))].filter((_, i) => i % 3 === part);
    const bad = [];
    for (const s of slugs) {
      const p = await page(`/if/${s}`, { width: 360 });
      bad.push(...(await p.ev(`(async()=>{const out=[];const a=document.querySelector('.fol select');const tick=()=>new Promise(r=>setTimeout(r));
        for(const m of [...a.options].map(o=>o.value)){Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(a,m);a.dispatchEvent(new Event('change',{bubbles:true}));await tick();
          const n=+document.querySelector('.fol-n b').textContent,k=document.querySelectorAll('.fol-shelf li').length,box=document.querySelector('.fol-shelf').getBoundingClientRect();
          const spill=[...document.querySelectorAll('.fol-shelf button')].some(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<box.top-30});
          const hit=[...document.querySelectorAll('.fol-shelf ul')].some(u=>{const r=[...u.querySelectorAll('.fol-tag')].map(e=>e.getBoundingClientRect());return r.some((x,i)=>i&&x.left<r[i-1].right-1)});
          for(const e of document.querySelectorAll('.fol-shelf button')){const g=!!e.querySelector('.gone');e.click();await tick();const t=document.querySelector('.fol-answer')?.textContent??'';if(!t.includes('이거 있어요')||(g&&t.includes('있는 것부터')))out.push(m+' ${s} 안내 없음')}
          if(n!==k||spill||hit)out.push(m+' ${s}'+(spill?' 넘침':'')+(hit?' 이름표 겹침':'')+n)}return out})()`)));
      await p.close();
    }
    check('화면', `질문 ${slugs.length}개의 모든 AI가 선반 안에 들어감 (${part + 1}/3)`, slugs.length && !bad.length, `${bad.length}개: ${bad.slice(0, 5).join(' / ')}`);
  })),
  flow('"하나만 고르면": 질문을 바꾸면 그 질문의 말이 나옴', async () => {
    const p = await page('/found');
    const last = only.questions.at(-1);
    await p.ev(`(()=>{const e=document.querySelector('#only select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(last.slug)});e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await z(150);
    const got = await p.ev("[...document.querySelectorAll('.only-list li')].map(e=>e.textContent)");
    check('눌러 보기', '"하나만 고르면": 고른 질문의 원문이 주별로 나옴', got.length === last.picks.length && last.picks.every((x, i) => got[i].includes(x.name) && got[i].includes(x.q)), last.slug);
    await p.close();
  }),
  flow('판정이 얼굴로 보임', async () => {
    // 390×664는 주소창이 보이는 아이폰 Safari의 높이입니다
    const p = await page('/', { height: 664 });
    const at = () => p.ev("(()=>{const r=q=>document.querySelector(q)?.getBoundingClientRect();const f=r('.ask-face');return {face:f?Math.round(f.bottom):0,wide:f?.width??0,tiles:Math.round(r('.can-list').bottom),coats:+document.querySelector('.ask-face')?.dataset.jars,mm:[...document.querySelectorAll('.ask-say [data-on=true] .ask-mm,.ask-say > [data-on=true] .ask-mm')].map(e=>e.innerText.trim()).join()}})()");
    const two = await at();
    check('첫 화면', '390×664에서 얼굴 판정과 네 기능이 함께 보임', two.wide > 90 && two.face <= 664 && two.tiles <= 664, JSON.stringify(two));
    await p.tap('다 썼다면?', '.ask');
    const one = await at();
    check('눌러 보기', '다 썼다면 얼굴의 크림이 두 겹에서 한 겹으로', two.coats === 2 && one.coats === 1 && two.mm.includes('두 통') && one.mm.includes('한 통'), `${two.mm} → ${one.mm}`);
    // 바르는 도중에 다시 눌러도 처음부터 다시 하지 않고, 마지막에 누른 답에서 멈춥니다
    await p.c('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const mid = await p.ev("(async()=>{const f=()=>parseFloat(getComputedStyle(document.querySelector('.ask-face')).getPropertyValue('--front'));const b=()=>document.querySelector('.ask-next .btn:nth-child(2)').click();const fr=()=>new Promise(requestAnimationFrame);b();const t=performance.now();while(f()<30&&performance.now()-t<3000)await fr();const before=f();b();await fr();const after=f();await new Promise(r=>setTimeout(r,1300));return {before,after,end:f(),wet:+getComputedStyle(document.querySelector('.ask-face .wet')).opacity}})()");
    check('눌러 보기', '바르는 도중에 다시 눌러도 그 자리에서 이어지고 끝에는 물든 색이 남지 않음', mid.before >= 30 && mid.before < 100 && mid.after > 0 && mid.end === 0 && mid.wet === 0, JSON.stringify(mid));
    await p.close();
  }),
  flow('핵심 기능 네 가지: 한 화면에 다 보이고, 립은 그대로 안으로 들어감', async () => {
    const q = await page('/', { width: 1440, height: 900 });
    const doors = await q.ev("[...document.querySelectorAll('.can-list a')].map(e=>({bottom:Math.round(e.getBoundingClientRect().bottom),scene:e.querySelector('.door-art').innerHTML}))");
    check('첫 화면', '1440×900에서 서로 다른 타일 네 개가 한 화면에 들어옴', doors.length === 4 && new Set(doors.map((d) => d.scene)).size === 4 && doors.every((d) => d.bottom <= 900), doors.map((d) => d.bottom).join(', '));
    const href = await q.ev("document.querySelector('.can-list a[href^=\"/recommendBySkin\"]').getAttribute('href')");
    const shade = new URLSearchParams(href.split('#')[1]).get('shade');
    if (shade) {
      await q.ev("document.querySelector('.can-list a[href^=\"/recommendBySkin\"]').click()");
      check('눌러 보기', '거울: 보던 립과 색으로 화장 거울이 열림', await q.until(`location.pathname==='/recommendBySkin'&&document.querySelector('[data-text=detail]')?.textContent.includes(${JSON.stringify(shade)})`), shade);
      check('눌러 보기', '화장 거울 화면 오류 없음', !q.errors.length, q.errors[0]);
    }
    await q.close();
  }),
  flow('다크 모드', async () => {
    const p = await page('/', { width: 1440, height: 900, dark: true });
    await p.shot('dark', true);
    check('화면', '다크 모드 오류 없음', !p.errors.length, p.errors[0]);
    await p.close();
  }),
  flow('다시 볼 날이 된 사람', async () => {
    const later = [{ productId: B.id, name: B.name, category: B.category, verdict: 'use', week: '2026-12-13', due: day(0) }];
    const p = await page('/', { storage: { 'vanity.saved.v1': [own(day(-90))], 'vanity.later.v1': later } });
    check('눌러 보기', '다시 볼 날을 알림', await p.until(`${TEXT}.includes('다시 볼 날이에요')`));
    const low = await p.ev("Math.round(document.querySelector('.can-list').getBoundingClientRect().bottom)");
    check('첫 화면', '다시 볼 날에도 네 기능이 844px 안', low <= 844, `${low}px`);
    await p.tap(B.name, '.chk-waiting');
    check('눌러 보기', '다 썼는지 물음', await p.until(`${TEXT}.includes('제품은 다 썼나요?')`));
    await p.shot('m-due');
    await p.tap('다 썼어요', '.later');
    check('눌러 보기', '다 쓰면 답이 사도 돼요로 바뀜', await p.until("document.querySelector('.chk-title')?.textContent.includes('사도 돼요')"));
    await p.close();
    const cal = await page(`/#check=${encodeURIComponent(B.id)}`, { storage: { 'vanity.saved.v1': [own()] } });
    check('눌러 보기', '달력 주소로 열면 그 제품이 골라짐', await cal.until("!!document.querySelector('.chk-verdict')"));
    await cal.close();
  }),
  ...[['서버 오류', (m) => ({ responseCode: 500 }), "document.querySelector('.quote-status button')", 0], ['느린 응답', null, `window.sawSlow`, 1]].map(([name, fail, expr]) =>
    flow(`원문 ${name}`, async () => {
      const p = await page('/', {
        storage: { 'vanity.saved.v1': [own()] },
        before: async (c, on) => {
          await c('Fetch.enable', { patterns: [{ urlPattern: '*/quotes/*' }] });
          on((m) => m.method === 'Fetch.requestPaused' && fail && c('Fetch.fulfillRequest', { requestId: m.params.requestId, ...fail(m) }).catch(() => {}));
        },
      });
      // 늦는다는 안내는 4~10초 사이에만 나옵니다. 컴퓨터가 바빠 그 사이를 놓치지 않게, 뜬 순간을 화면에서 적어 둡니다
      await p.ev("new MutationObserver(()=>{if(document.querySelector('.quote-status')?.textContent.includes('늦어지고'))window.sawSlow=true}).observe(document.body,{subtree:true,childList:true,characterData:true})");
      await p.ev(`location.hash='check=${encodeURIComponent(B.id)}'`);
      // 화면이 늦게 뜬 만큼 제한 시간을 까먹지 않게, 판정이 나온 뒤부터 잽니다
      await p.until("!!document.querySelector('.chk-verdict .chk-title')", 20000);
      check('오류 안내', `원문 ${name}을 알려 줌`, await p.until(`!!(${expr})&&!!document.querySelector('.quote-status')`), await p.ev("document.querySelector('.quote-status')?.textContent ?? (document.querySelector('.chk-verdict .quotes') ? '원문이 이미 나옴' : '안내 없음')"));
      check('오류 안내', `원문 ${name}에도 판정은 그대로`, await p.ev("!!document.querySelector('.chk-verdict .chk-title')?.textContent"));
      await p.ev("document.querySelector('.chk-why').open=true");
      await p.ev("document.querySelector('.quote-status').scrollIntoView({block:'center'})");
      await p.shot(fail ? 's-error' : 's-slow');
      if (fail) {
        await p.c('Fetch.disable');
        await p.tap('다시 불러오기', '.chk-verdict');
        check('오류 안내', '다시 불러오면 원문이 나옴', await p.until("!!document.querySelector('.chk-verdict .quotes')&&!document.querySelector('.quote-status')"));
      }
      await p.close();
    }),
  ),
  flow('내 화장대가 있는 사람: 가진 것으로 시작', async () => {
    const p = await page('/', { storage: { 'vanity.saved.v1': [own()] } });
    check('눌러 보기', '첫 답이 내 화장대의 제품으로 시작함', await p.until(`document.querySelectorAll('.ask select')[1]?.value===${JSON.stringify(A.id)}`) && !(await p.ev("document.querySelectorAll('.ask label')[1].textContent.includes('예시')")));
    await p.close();
    const t = await page('/tone');
    check('눌러 보기', '호수 재기는 베이스로 열림', await t.until("document.querySelector('.tone-tabs [aria-pressed=\"true\"]')?.textContent.includes('베이스')"));
    await t.close();
    const y = await page('/layers');
    const fit = await y.until("(()=>{const h=document.querySelector('.band'),b=[...h?.querySelectorAll('.btn.primary')??[]][0];return !!b&&/약 \\d+mm/.test(h.textContent)&&b.getBoundingClientRect().bottom<844})()");
    check('첫 화면', '쌓아 보기: 답과 그림과 버튼이 첫 화면 안', fit);
    check('눌러 보기', '기능을 쓴 뒤 나머지 세 기능으로 이어짐', await y.ev("[...document.querySelectorAll('.others a')].map(a=>new URL(a.href).pathname).join()==='/recommendBySkin,/mirror,/tone'"));
    await y.close();
  }),
  flow('살 제품을 직접 넣기: 판정 → 미루기 → 다시 오기 → 다 썼어요', async () => {
    const p = await page('/');
    await p.ev("document.querySelector('.l-check input').focus()");
    await p.c('Input.insertText', { text: '자작나무' });
    await p.tap('라운드랩 자작나무 수분 선크림', '.chk-results');
    const both = "[...document.querySelectorAll('.ask select')].map(e=>e.selectedOptions[0].textContent).join('|')";
    check('직접 넣기', '찾은 제품이 사려는 것에 들어감', await p.until(`${both}.startsWith('라운드랩 자작나무 수분 선크림|')`), await p.ev(both));
    // 가진 것도 직접 찾아 넣습니다
    await p.ev("document.querySelector('.l-check input').focus()");
    await p.c('Input.insertText', { text: '구달 맑은 어성초' });
    await p.until("!!document.querySelector('.chk-pop .side')");
    await p.ev("document.querySelector('.chk-pop .side').click()");
    check('직접 넣기', '검색한 제품을 집에 있는 것에 넣음', await p.until(`${both}.startsWith('라운드랩 자작나무 수분 선크림|구달')`), await p.ev(both));
    await p.ev("(()=>{const e=document.querySelectorAll('.ask select')[1];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,[...e.options].find(o=>o.textContent==='닥터지 그린 마일드 업 선 플러스').value);e.dispatchEvent(new Event('change',{bubbles:true}))})()");
    const title = (t) => p.until(`document.querySelector('.chk-title,.ask-title')?.textContent.includes('${t}')`);
    check('직접 넣기', '있는 것부터 쓰기가 나옴', await title('있는 것부터 쓰기'));
    await p.tap('다 쓸 때쯤 다시 보기', '.l-check');
    await p.tap('한두 달 전', '.later');
    await p.tap('절반쯤', '.later');
    await p.tap('로 저장', '.later');
    await p.until("!!document.querySelector('.later.saved')");
    await p.c('Page.reload');
    await z(800);
    check('직접 넣기', '미뤄 둔 제품이 맨 위에 있음', await p.until("document.querySelector('.chk-waiting')?.textContent.includes('라운드랩 자작나무')"));
    await p.tap('라운드랩 자작나무', '.chk-waiting');
    await p.tap('다 썼어요', '.chk-owned');
    check('직접 넣기', '다 쓰면 사도 돼요로 바뀜', await title('사도 돼요'));
    await p.close();
  }),
  flow('화면을 그리다 난 오류', async () => {
    // 주소 뒤의 값을 읽는 순간 한 번 오류를 내서, 진짜로 app/error.tsx가 나오는지 봅니다
    const p = await page('/#harness-error', {
      before: (c) => c('Page.addScriptToEvaluateOnNewDocument', { source: "window.__fail=true;const U=URLSearchParams;window.URLSearchParams=class extends U{constructor(x){if(window.__fail&&x==='harness-error')throw new Error('하네스가 낸 오류');super(x)}}" }),
    });
    check('오류 안내', '화면 오류를 알리고 다시 시도하게 함', await p.until("document.querySelector('[role=alert]')?.textContent.includes('다시 시도해 주세요')"));
    await p.shot('s-crash');
    await p.ev('window.__fail=false');
    await p.tap('다시 시도하기');
    check('오류 안내', '다시 시도하면 첫 화면이 돌아옴', await p.until("!!document.querySelector('.l-check input')"));
    await p.close();
  }),
  flow('검색 결과 없음', async () => {
    const p = await page('/');
    await p.ev("document.querySelector('.l-check input').focus()");
    await p.c('Input.insertText', { text: '없는제품이름' });
    check('오류 안내', '검색 결과가 없으면 알리고 종류를 고르게 함', await p.until("document.querySelector('.chk-missing')?.textContent.includes('검색 결과가 없어요')&&document.querySelectorAll('.chk-missing button').length===8"));
    await p.shot('s-empty');
    await p.tap('선크림', '.chk-missing');
    check('오류 안내', '종류를 고르면 다음 단계로 이어짐', await p.until("document.querySelector('.chk-item')?.textContent.includes('없는제품이름')"));
    await p.close();
  }),
  ...[320, 360, 390, 430].map(width => flow(`발색 비교 ${width}px`, async () => {
    const p = await page('/recommendBySkin', { width, height: 844 });
    const ready = await p.until("document.querySelector('[data-box] canvas')?.width>300&&!!document.querySelector('[data-finding]:not([hidden])')");
    check('모바일 발색', `${width}px 기본 얼굴과 데이터 발견 표시`, ready);
    if (ready) {
      const order = await p.ev("document.querySelector('[data-box]').getBoundingClientRect().bottom<=document.querySelector('[data-finding]').getBoundingClientRect().top");
      check('모바일 발색', `${width}px 사진이 발색 발견보다 먼저 표시`, order);
      await p.tap('두 제품 입어 보기');
      const pair = await p.until("document.querySelectorAll('[data-lip-comparison]:not([hidden]) strong').length===2&&document.querySelector('[name=pairLink]').value.includes('aShade=')");
      check('모바일 발색', `${width}px 두 호수 및 공유 링크 표시`, pair);
      if (pair) {
        const layout = await p.ev(`(()=>{
          const photo=document.querySelector('[data-box]').getBoundingClientRect();
          const pair=document.querySelector('[data-lip-comparison]').getBoundingClientRect();
          const controls=[...document.querySelectorAll('[data-photo-actions] button')];
          return {
            noOverflow:document.documentElement.scrollWidth<=innerWidth,
            adjacent:pair.top>=photo.bottom&&pair.bottom-photo.top<=innerHeight,
            targets:controls.every(button=>button.getBoundingClientRect().height>=44)
          };
        })()`);
        check('모바일 발색', `${width}px 사진과 두 호수를 한 화면에서 확인`, layout.adjacent);
        check('모바일 발색', `${width}px 가로 넘침 없이 주요 버튼 44px 확보`, layout.noOverflow&&layout.targets);
        await p.shot(`m-lip-pair-${width}`);
      }
    }
    await p.close();
  })),
  ...[['/', 390], ['/found', 390], ['/found', 1440], ['/vanity', 390], ['/c/sun', 390], ['/', 360], ['/', 1440], ['/', 1024], ['/layers', 390], ['/recommendBySkin', 360], ['/recommendBySkin', 390], ['/recommendBySkin', 1440], ['/vanity', 1440], ['/if/beauty-moisturizer-best-general-3', 390]].map(([path, width]) =>
    flow(`${path} ${width}px`, async () => {
      const p = await page(path, { width, height: width < 768 ? 844 : 900 });
      const m = await p.ev(`(()=>{
        const seen=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&getComputedStyle(e).visibility!=='hidden'};
        const inline=e=>e.tagName==='A'&&getComputedStyle(e).display==='inline';
        const small=[...document.querySelectorAll('button,a,summary,select')].filter(e=>seen(e)&&!e.closest('.skip')&&!inline(e)&&e.getBoundingClientRect().height<40).map(e=>(e.textContent||e.ariaLabel||'').trim().slice(0,18)+' '+Math.round(e.getBoundingClientRect().height));
        const texts=[...document.querySelectorAll('main *, .panel *')].filter(e=>seen(e)&&!e.closest('svg,.sr')&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
        return {over:document.documentElement.scrollWidth-innerWidth,height:document.documentElement.scrollHeight,small,font:Math.min(...texts.map(e=>parseFloat(getComputedStyle(e).fontSize)))}})()`);
      check('화면', `${path} ${width}px 옆으로 넘치지 않음`, m.over <= 0, m.over > 0 ? `${m.over}px` : '');
      if (width < 768) {
        check('화면', `${path} ${width}px 누르는 곳 40px 이상`, !m.small.length, m.small.length ? `${m.small.length}개: ${m.small.slice(0, 6).join(', ')}` : '');
        check('화면', `${path} ${width}px 글자 11px 이상`, m.font >= 11, `${m.font}px`);
      }
      metrics[`${path} ${width}px 높이`] = m.height;
      metrics[`${path} ${width}px 작은 버튼`] = m.small.length;
      await p.shot(`${width}${path.replace(/\W/g, '-')}`, true);
      check('화면', `${path} ${width}px 오류 없음`, !p.errors.length, p.errors[0]);
      await p.close();
    }),
  ),
]);

/* ---------- 결과 ---------- */
clearTimeout(guard);
const bad = rows.filter((r) => !r.ok);
for (const g of new Set(rows.map((r) => r.group))) {
  const list = rows.filter((r) => r.group === g);
  console.log(`${list.every((r) => r.ok) ? '통과' : '실패'}  ${g} ${list.filter((r) => r.ok).length}/${list.length}`);
  for (const r of list) if (!r.ok || (r.note && g === '숫자')) console.log(`      ${r.ok ? '' : 'X '}${r.name}${r.note ? `: ${r.note}` : ''}`);
}
const last = join(OUT, 'last.json');
const before = existsSync(last) ? JSON.parse(readFileSync(last, 'utf8')).metrics : {};
for (const [k, n] of Object.entries(metrics)) console.log(`      ${k}: ${n}${before[k] !== undefined && before[k] !== n ? ` (전에는 ${before[k]})` : ''}`);
writeFileSync(last, JSON.stringify({ at: new Date().toISOString(), base: BASE, metrics, failed: bad }, null, 2));
console.log(`\n${rows.length - bad.length}/${rows.length} 통과. 화면 그림: .harness/`);
finish(bad.length ? 1 : 0);
