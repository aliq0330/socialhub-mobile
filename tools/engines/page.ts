/**
 * The page around an engine of the trial (docs/ENGINE-TRIAL.md): thumb stick, jump, the running numbers, the measurement and its table. The same for both engines,
 * which know it only as `window.bench`. It is bundled into `public/engines/` by `tools/engines/build.mjs`. Words come from the app (`#w=`), Turkish without it.
 */
import { createTrial, type Row, type Way } from '../../src/features/moderation/engines/meter.ts';
import { shareOfScreen } from '../../src/features/moderation/engines/scene.ts';

const WORDS: Record<string, string> = { measure: 'Ölç', jump: 'Zıpla', people: 'Kişi', fps: 'FPS', slow: 'Yavaş kare', longest: 'En uzun', work: 'İş', again: 'Kapat', loading: 'Yükleniyor', failed: 'Açılamadı' };
type App = { ReactNativeWebView?: { postMessage(text: string): void } };

export function openPage(way: Way, title: string) {
  const hash = new URLSearchParams(location.hash.slice(1));
  try { Object.assign(WORDS, JSON.parse(hash.get('w') ?? '{}')); } catch { /* the Turkish words stay */ }
  const inset = Number(hash.get('top')) || 0;
  // the engines ask the browser how sharp the screen is: every way draws the same number of pixels
  const dpr = window.devicePixelRatio;
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => shareOfScreen(innerWidth, innerHeight, dpr) });

  const el = (tag: string, style: string, text = '', into: HTMLElement = document.body) => { const e = document.createElement(tag); e.style.cssText = style; e.textContent = text; into.append(e); return e; };
  const pad = 'position:fixed;z-index:5;display:flex;align-items:center;justify-content:center;border:0;color:#fff;background:#2a1f5ce6;border-radius:18px;font:600 15px -apple-system,system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;';
  const top = `calc(env(safe-area-inset-top, 0px) + ${10 + inset}px)`;
  const info = el('div', `position:fixed;z-index:5;left:calc(env(safe-area-inset-left,0px) + 12px);top:${top};color:#fff;background:#0009;border-radius:10px;padding:6px 10px;font:600 13px ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none`, WORDS.loading);
  const stick = el('div', `${pad}left:calc(env(safe-area-inset-left,0px) + 22px);bottom:calc(env(safe-area-inset-bottom,0px) + 26px);width:124px;height:124px;border-radius:62px;background:#2a1f5c99`);
  const knob = el('div', 'width:52px;height:52px;border-radius:26px;background:#b8f34a;pointer-events:none', '', stick);
  const jump = el('button', `${pad}right:calc(env(safe-area-inset-right,0px) + 22px);bottom:calc(env(safe-area-inset-bottom,0px) + 40px);width:92px;height:84px`, WORDS.jump);
  const start = el('button', `${pad}right:calc(env(safe-area-inset-right,0px) + 12px);top:${top};height:44px;padding:0 18px;background:#b8f34a;color:#14102b`, WORDS.measure);
  start.style.display = 'none';

  const state = { x: 0, y: 0, jump: false, look: 0, count: 8, auto: false };
  const thumb = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect();
    let [x, y] = [(e.clientX - r.left - 62) / 42, (e.clientY - r.top - 62) / 42];
    const long = Math.hypot(x, y); if (long > 1) { x /= long; y /= long; }
    state.x = x; state.y = y; knob.style.transform = `translate(${x * 42}px,${y * 42}px)`;
  };
  const rest = () => { state.x = state.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); thumb(e); });
  stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) thumb(e); });
  for (const n of ['pointerup', 'pointercancel'] as const) stick.addEventListener(n, rest);
  jump.addEventListener('pointerdown', () => { state.jump = true; });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) jump.addEventListener(n, () => { state.jump = false; });
  const veil = el('div', 'position:fixed;inset:0;z-index:4;touch-action:none');
  let held = -1; let last = 0;
  veil.addEventListener('pointerdown', (e) => { held = e.pointerId; last = e.clientX; veil.setPointerCapture(e.pointerId); });
  veil.addEventListener('pointermove', (e) => { if (e.pointerId === held) { state.look -= (e.clientX - last) * 0.006; last = e.clientX; } });
  for (const n of ['gesturestart', 'dblclick', 'contextmenu'] as const) document.addEventListener(n, (e) => e.preventDefault());
  // on a computer: the arrows and the space bar
  const keys = new Set<string>();
  const key = (e: KeyboardEvent, on: boolean) => { if (on) keys.add(e.code); else keys.delete(e.code); state.x = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')); state.y = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')); state.jump = keys.has('Space'); };
  addEventListener('keydown', (e) => key(e, true)); addEventListener('keyup', (e) => key(e, false));

  /* ---- time: how far apart the pictures are, and how long the engine was busy with each */
  const ask = window.requestAnimationFrame.bind(window);
  let busy = 0;
  window.requestAnimationFrame = (f) => ask((t) => { const from = performance.now(); try { f(t); } finally { busy += performance.now() - from; } });
  let trial: ReturnType<typeof createTrial> | null = null;
  let ready = false; let before = 0; let n = 0; let sum = 0; let since = 0; let long = 0;
  const line = (fps: string, ms: string, work: string) => `${title}\n${fps} ${WORDS.fps}  ${state.count} ${WORDS.people}\n${WORDS.longest} ${ms} ms\n${WORDS.work} ${work} ms`;
  const tick = (now: number) => {
    ask(tick);
    const gap = before ? now - before : 0; before = now;
    const work = busy; busy = 0;
    if (!ready || gap <= 0) return;
    trial?.frame(now, gap, work);
    n += 1; sum += work; long = Math.max(long, gap);
    if (!since) since = now;
    if (now - since >= 1000) { info.textContent = line(((n * 1000) / (now - since)).toFixed(0), long.toFixed(0), (sum / n).toFixed(1)); n = sum = long = 0; since = now; }
  };
  ask(tick);

  const say = (m: object) => (window as App).ReactNativeWebView?.postMessage(JSON.stringify(m));
  const table = (rows: readonly Row[]) => {
    const box = el('div', 'position:fixed;z-index:9;inset:0;background:#0c0820f2;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font:600 15px -apple-system,system-ui,sans-serif');
    el('div', 'font-size:20px', title, box);
    const t = el('table', 'border-spacing:14px 8px;text-align:right', '', box);
    for (const r of [[WORDS.people, WORDS.fps, WORDS.slow, WORDS.longest, WORDS.work], ...rows.map((x) => [x.count, x.fps, `${x.slow} ms`, `${x.longest} ms`, `${x.work} ms`])]) { const tr = el('tr', '', '', t); for (const c of r) el('td', '', String(c), tr); }
    const close = el('button', `${pad}position:static;height:46px;padding:0 24px`, WORDS.again, box);
    close.addEventListener('click', () => box.remove());
  };
  start.addEventListener('click', () => {
    if (trial) return;
    start.style.display = 'none'; state.auto = true;
    trial = createTrial((count) => { state.count = count; }, (rows) => {
      trial = null; state.auto = false; state.count = 8; start.style.display = 'flex';
      table(rows); say({ way, rows });
      (window as unknown as { rows: readonly Row[] }).rows = rows;
    });
  });
  const bench = {
    state,
    /** Everything the engine asks for, in one call: crossing from Godot to the browser costs time. */
    read(): string { const s = `${state.x.toFixed(3)},${state.y.toFixed(3)},${state.jump ? 1 : 0},${state.look.toFixed(4)},${state.count},${state.auto ? 1 : 0}`; state.look = 0; return s; },
    ready() { ready = true; info.textContent = title; start.style.display = 'flex'; say({ ready: way }); },
    failed(why: unknown) { info.textContent = `${WORDS.failed}\n${String(why).slice(0, 200)}`; },
  };
  (window as unknown as { bench: typeof bench }).bench = bench;
  return bench;
}
