/**
 * /layers를 진짜 브라우저에서 눌러 보는 확인. 기존 하네스(scripts/harness.mjs)와 따로 돕니다.
 *
 *   npm run build && node scripts/face/check.mjs           첫 HTML, 눌러 보기, 오류 안내, 화면 폭
 *   npm run build && node scripts/face/check.mjs --shots   3D를 못 쓰는 기기에 보여 줄 그림(public/layers)만 다시 찍기
 *
 * 그림은 .harness/layers-*.png에 남습니다. 얼굴이 어색하지 않은지는 숫자로 잴 수 없어 직접 봅니다.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, '.harness');
const REMOTE = process.env.HARNESS_BASE;
const BASE = REMOTE ?? 'http://localhost:3127';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9397;
mkdirSync(OUT, { recursive: true });

const z = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const rows = [];
const check = (name, ok, note = '') => rows.push({ name, ok: !!ok, note: String(note) });
const kids = [];
const profile = mkdtempSync(join(tmpdir(), 'layers-'));
const finish = async (code) => {
  kids.forEach((k) => k.kill());
  await z(400);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* 크롬이 아직 잡고 있으면 임시 폴더에 남습니다 */ }
  process.exit(code);
};
process.on('uncaughtException', (e) => { console.log(e); finish(2); });
setTimeout(() => { console.log('시간 초과', rows.filter((r) => !r.ok)); finish(2); }, 100000);

if (!REMOTE) kids.push(spawn(process.execPath, [join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', '3127'], { cwd: ROOT, stdio: 'ignore' }));
kids.push(spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' }));
const get = async (url) => { for (let i = 0; i < 100; i++) { try { return await fetch(url); } catch { await z(150); } } throw new Error(`열리지 않음: ${url}`); };

/* ---------- 첫 HTML. 숫자는 lib/layers.ts를 쓰지 않고 따로 셉니다 ---------- */
const face = json('data/face.json');
const html = await (await get(`${BASE}/layers`)).text();
const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const n = Number(/매번 샀다면 (\d)/.exec(text)?.[1]);
check('첫 HTML에 두께가 있고 따로 센 값과 같음', text.includes(`약 ${Math.round((n * 500) / face.faceCm2)}mm`), `${n}통`);
check('첫 HTML에 기간이 있고 따로 센 값과 같음', text.includes(`약 ${Math.round((n * 50) / 1.54 / 30)}달`) || text.includes(`약 ${Math.round((n * 50) / (0.002 * face.faceCm2) / 30)}달`));
check('첫 HTML에 50ml 가정, 측정 주, GenRank 링크', text.includes('50ml') && /주 측정/.test(text) && html.includes('https://www.genrank.com/ko-kr/q/'));
check('색인 가능, 공유 그림 있음', !/noindex/.test(html) && /og:image/.test(html));

/* ---------- 브라우저 ---------- */
const ws = new WebSocket((await (await get(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const wait = new Map();
const hear = new Set();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } else hear.forEach((f) => f(m));
};
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, sessionId })); });

async function page({ width = 390, height = 844, dark = false, reduce = false, storage = {}, script = '', before } = {}) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const c = (m, p) => send(m, p, sessionId);
  const errors = [];
  hear.add((m) => { if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); });
  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable'].map((m) => c(m)));
  await c('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: width < 768 });
  await c('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
  await c('Page.addScriptToEvaluateOnNewDocument', { source: Object.entries(storage).map(([k, v]) => `localStorage.setItem('${k}',${JSON.stringify(JSON.stringify(v))})`).join(';') + ';' + script });
  await before?.(c, (f) => hear.add((m) => m.sessionId === sessionId && f(m)));
  const ev = async (x) => { const r = await c('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const until = async (x, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await z(80)) if (await ev(x).catch(() => false)) return true; return false; };
  const tap = async (label) => {
    const at = `(()=>{const e=[...document.querySelectorAll('main button')].find(e=>e.textContent.includes(${JSON.stringify(label)}));if(!e)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`;
    if (!(await until(`!!${at}`, 4000))) throw new Error(`버튼이 없음: ${label}`);
    const [x, y] = await ev(at);
    for (const type of ['mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await z(150);
  };
  const pick = (i, value) => ev(`(()=>{const e=document.querySelectorAll('main select')[${i}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  const shot = async (name, clip) => writeFileSync(join(OUT, `layers-${name}.png`), Buffer.from((await c('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) })).data, 'base64'));
  await c('Page.navigate', { url: `${BASE}/layers` });
  await until("document.readyState==='complete'");
  await z(400);
  return { c, ev, until, tap, pick, shot, errors, close: () => send('Target.disposeBrowserContext', { browserContextId }) };
}
const STAGE = "document.querySelector('[data-stage]').dataset.stage";
const DONE = "[...document.querySelectorAll('main [role=status]')].some(e=>e.textContent.includes('다 쌓았어요'))";
const BIG = "[...document.querySelectorAll('main [aria-live] p')][1].textContent";
const NOW = "document.querySelector('[data-stage]').nextElementSibling.querySelector('b')?.textContent";
const flow = async (name, fn) => { try { await fn(); } catch (e) { check(name, false, e.message); } };
const own = (k) => ({ 'vanity.saved.v1': Array.from({ length: k }, (_, i) => ({ productId: `t${i}`, name: `시험 크림 ${i + 1}`, category: 'cream', status: 'own', savedAt: '' })) });

const jobs = [
  () => flow('쌓기', async () => {
    const p = await page();
    const bottom = await p.ev("Math.round([...document.querySelectorAll('main button')].find(e=>e.textContent.includes('얼굴에 다')).getBoundingClientRect().bottom)");
    check('390px 첫 화면에 버튼까지 들어옴', bottom <= 844, `${bottom}px`);
    await p.shot('m-first');
    await p.tap('얼굴에 다 발라 보기');
    check('얼굴이 나옴', await p.until(`${STAGE}==='ready'`));
    check('다 쌓임', await p.until(DONE));
    check('마지막 두께가 문장과 같음', (await p.ev(NOW)) === (await p.ev(BIG)), await p.ev(NOW));
    await z(1800);
    await p.shot('m-face');
    await p.pick(1, 'sunscreens-ko');
    await z(200);
    check('질문을 바꾸면 화장품으로 돌아감', (await p.ev(STAGE)) === 'shelf');
    await p.tap('흔히 바르는 양');
    check('적게 바르면 오래 쓰고, SPF 주의가 나옴', await p.ev("(t=>/약 \\d+(달|년)/.test(t)&&t.includes('막지는 못해요'))(document.querySelector('main [aria-live]').textContent)"), await p.ev("document.querySelector('main [aria-live]').textContent.match(/약 \\d+(달|년)/)[0]"));
    check('선크림은 온몸 횟수도 알려 줌', await p.ev("document.querySelector('main [aria-live]').textContent.includes('온몸에 바르면')"));
    check('쌓기 화면 오류 없음', !p.errors.length, p.errors[0]);
    await p.close();
  }),
  () => flow('내가 가진 것', async () => {
    const p = await page({ storage: own(2) });
    await p.tap('내가 가진 것으로');
    check('화장대에 담은 것이 나옴', await p.ev("document.body.innerText.includes('시험 크림 2')"));
    const a = await p.ev(BIG);
    await p.tap('새것');
    check('남은 양을 바꾸면 두께가 바뀜', (await p.ev(BIG)) !== a, `${a} → ${await p.ev(BIG)}`);
    await p.shot('m-mine');
    check('화장대를 고치지 않음', (await p.ev("JSON.parse(localStorage['vanity.saved.v1']).length")) === 2);
    await p.close();
  }),
  () => flow('불러오기 실패', async () => {
    let fail = true;
    const p = await page({ before: async (c, on) => {
      await c('Fetch.enable', { patterns: [{ urlPattern: '*face.glb' }] });
      on((m) => m.method === 'Fetch.requestPaused' && c(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest', { requestId: m.params.requestId, ...(fail ? { errorReason: 'Failed' } : {}) }));
    } });
    await p.tap('얼굴에 다 발라 보기');
    check('실패를 알리고 숫자는 그대로', (await p.until(`${STAGE}==='fail'`)) && /mm/.test(await p.ev(BIG)));
    await p.shot('m-fail');
    fail = false;
    await p.tap('다시 불러오기');
    check('다시 불러오면 얼굴이 나옴', await p.until(`${STAGE}==='ready'`));
    await p.close();
  }),
  () => flow('느린 연결', async () => {
    const p = await page({ before: async (c, on) => {
      await c('Fetch.enable', { patterns: [{ urlPattern: '*face.glb' }] });
      on((m) => m.method === 'Fetch.requestPaused' && setTimeout(() => c('Fetch.continueRequest', { requestId: m.params.requestId }), 5500));
    } });
    await p.tap('얼굴에 다 발라 보기');
    check('4초 넘으면 늦어진다고 알림', await p.until("document.querySelector('main').textContent.includes('늦어지고 있어요')", 5200));
    check('늦게라도 얼굴이 나옴', await p.until(`${STAGE}==='ready'`));
    await p.close();
  }),
  () => flow('WebGL 없음', async () => {
    const p = await page({ script: "const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}" });
    await p.tap('얼굴에 다 발라 보기');
    check('WebGL이 없으면 그림이 나옴', await p.until("document.querySelector('[data-stage=flat] img')?.naturalWidth>0"));
    await p.shot('m-flat');
    await p.close();
  }),
  () => flow('내 사진', async () => {
    const asked = [];
    const p = await page({ before: async (c, on) => on((m) => m.method === 'Network.requestWillBeSent' && asked.push(m.params.request)) });
    const choose = async (file) => {
      const { root } = await p.c('DOM.getDocument');
      const { nodeId } = await p.c('DOM.querySelector', { nodeId: root.nodeId, selector: 'main input[type=file]:not([capture])' });
      await p.c('DOM.setFileInputFiles', { nodeId, files: [join(ROOT, file)] });
    };
    const problem = "document.querySelector('main [role=alert]')?.textContent??''";
    await choose('README.md');
    check('사진이 아니면 알림', await p.until(`(${problem}).includes('열 수 없어요')`));
    await choose('public/landing/cut-lip.webp');
    check('얼굴이 없으면 알림', await p.until(`(${problem}).includes('얼굴을 찾지 못했어요')`, 30000));
    await p.shot('m-noface');
    await p.tap('얼굴에 다 발라 보기'); await p.until(DONE); await z(1800);
    await p.shot('m-base');
    const t = Date.now();
    await choose('scripts/face/sample-photo.jpg');
    check('사진을 고르면 내 얼굴형이 나옴', (await p.until("document.querySelector('main').textContent.includes('기본 얼굴로') && document.querySelector('[data-stage]').dataset.stage==='ready'", 30000)) && (await p.until(DONE)), `${Date.now() - t}ms`);
    await z(1800);
    await p.shot('m-own');
    check('두께는 기본 얼굴로 셌다고 알림', await p.ev("document.querySelector('main').textContent.includes('숫자는 모두 기본 얼굴로')"));
    const out = asked.filter((r) => (r.method !== 'GET' && !r.url.startsWith(BASE + '/_next')) || !/^(blob:|data:|http:..localhost)/.test(r.url));
    check('사진이나 얼굴 점을 밖으로 보내지 않음', REMOTE || !out.length, out.map((r) => `${r.method} ${r.url}`).join(' ') || `요청 ${asked.length}개`);
    await p.tap('기본 얼굴로');
    check('기본 얼굴로 돌아감', await p.until("!document.querySelector('main').textContent.includes('숫자는 모두 기본 얼굴로')"));
    check('내 사진 화면 오류 없음', !p.errors.length, p.errors[0]);
    await p.close();
  }),
  () => flow('PC, 다크, 동작 줄이기', async () => {
    const p = await page({ width: 1280, height: 900, dark: true, reduce: true });
    await p.tap('얼굴에 다 발라 보기');
    await p.until(`${STAGE}==='ready'`);
    check('동작 줄이기면 바로 다 쌓인 모습', await p.until(DONE, 1500));
    await z(700);
    await p.shot('pc-dark');
    await p.close();
  }),
  () => flow('화면 폭', async () => {
    const p = await page({ storage: own(5) });
    for (const mode of ['AI 말대로 샀다면', '내가 가진 것으로']) {
      await p.tap(mode);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await p.c('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 768 });
        await z(120);
        const m = await p.ev("({over:document.documentElement.scrollWidth-innerWidth,small:[...document.querySelectorAll('main button,main select,main summary')].filter(e=>e.getBoundingClientRect().height<40).map(e=>e.textContent.slice(0,12)),out:[...document.querySelectorAll('[data-stage] li')].filter(e=>{const r=e.getBoundingClientRect(),b=e.closest('[data-stage]').getBoundingClientRect();return r.left<b.left-1||r.right>b.right+1||r.top<b.top-1}).length})");
        check(`${mode} ${width}px 넘침 없음, 누르는 곳 40px 이상`, m.over <= 0 && !m.small.length && !m.out, JSON.stringify(m));
      }
    }
    await p.close();
  }),
];

if (process.argv.includes('--shots')) {
  const p = await page({ width: 460, height: 900, reduce: true });
  await p.c('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await p.ev("document.head.insertAdjacentHTML('beforeend','<style>html,body,.landing,[data-stage]{background:none!important}</style>')");
  await p.tap('내가 가진 것으로');
  await p.tap('하나 빼기');
  for (let k = 1; k <= 6; k++) {
    if (k > 1) { await p.tap('더하기'); await p.ev("[...document.querySelectorAll('main button')].filter(e=>e.textContent==='새것').forEach(e=>e.click())"); await z(100);
      // 한 번에 누르면 마지막 것만 바뀌므로 하나씩 누릅니다
      for (let i = 0; i < k - 1; i++) { await p.ev(`[...document.querySelectorAll('main button')].filter(e=>e.textContent==='새것')[${i}].click()`); await z(60); } }
    await p.tap('얼굴에 다 발라 보기');
    await p.until(DONE);
    await z(500);
    const clip = await p.ev("(()=>{const r=document.querySelector('[data-stage]').getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()");
    const { data } = await p.c('Page.captureScreenshot', { format: 'webp', quality: 82, clip });
    writeFileSync(join(ROOT, `public/layers/face-${k}.webp`), Buffer.from(data, 'base64'));
    await p.tap('화장품으로 돌아가기');
  }
  await p.close();
  // 켜 둔 서버는 새 그림을 모르므로 확인은 다시 실행합니다
  console.log('그림 6장을 찍었습니다');
  await finish(0);
}
await Promise.all(jobs.map((j) => j()));
const bad = rows.filter((r) => !r.ok);
for (const r of rows) console.log(`${r.ok ? ' ' : 'X'} ${r.name}${r.note ? `: ${r.note}` : ''}`);
console.log(bad.length ? `${bad.length}개 실패` : `모두 통과 (${rows.length}개)`);
finish(bad.length ? 1 : 0);
