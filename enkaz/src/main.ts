import { Sound } from './audio/sound.ts';
import { Rig } from './play/camera.ts';
import { Director } from './play/director.ts';
import { Controls } from './play/input.ts';
import { THREE, TIERS } from './render/shared.ts';
import { type Files, Stage, loadFiles } from './render/stage.ts';
import { Bot } from './sim/bot.ts';
import { Rng, type V3 } from './sim/math.ts';
import { idle } from './sim/player.ts';
import { STEP, World } from './sim/world.ts';
import { Hud, type Settings } from './ui/hud.ts';
import { firstLang, setLang, store } from './ui/text.ts';

const q = new URLSearchParams(location.search), phone = matchMedia('(pointer: coarse)').matches; setLang(firstLang());
const level = (v: string | null): Settings['quality'] | null => (v !== null && v in TIERS ? (v as Settings['quality']) : null);
// The app knows the class of its phone's graphics chip (`phone=`); a phone's browser says nothing useful about it: then it is taken for a middling one.
const first: Settings['quality'] = !phone ? 'high' : ({ weak: 'verylow', strong: 'medium' } as const)[q.get('phone') ?? ''] ?? 'low';
const share = (v: string | null): number => { const n = Number(v); return n >= 0.3 && n <= 1 ? n : 0; };
const chosen = level(q.get('q')) ?? level(store('quality')); const settings: Settings = { quality: chosen ?? level(store('auto')) ?? first, sharp: share(store('sharp')), sound: store('sound') !== '0', sense: Number(store('sense')) || 1 };
const canvas = document.getElementById('view') as HTMLCanvasElement, ui = document.getElementById('ui') as HTMLElement;
// If the newer way of drawing broke the last visit before its first seconds were over, this one uses the older way.
const broke = store('boot') === 'gpu'; if (broke) store('gl', '1'); const oldWay = q.get('gl') === '1' || (q.get('gl') !== '0' && store('gl') === '1');

let world: World, files: Files, stage: Stage, rig: Rig, director: Director; const sound = new Sound(); sound.muted = !settings.sound; let paused = false, busy = true, wasResult = false;
const reload = (): void => { store('boot', null); location.reload(); };
const hud: Hud = new Hud(ui, {
  play: () => { sound.start(); if (busy) return; world.begin(); controls.input.hook = false; void (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => undefined); },
  skip: () => { world.skip(); world.events = world.events.filter((e) => e.t === 'fight'); stage.meteor = null; }, pause: (on) => { paused = on; sound.pause(on); if (on) controls.release(); }, quit: () => void again(), again: () => void again().then(() => world.begin()), tick: () => sound.tick(),
  change: (s) => { if (s.sharp !== undefined) { settings.sharp = s.sharp; store('sharp', String(s.sharp)); stage.sharp = s.sharp; stage.resize(); } if (s.sound !== undefined) { settings.sound = s.sound; store('sound', s.sound ? '1' : '0'); sound.mute(!s.sound); } if (s.sense) { settings.sense = s.sense; controls.sense = s.sense; store('sense', String(s.sense)); } if (s.quality && s.quality !== settings.quality) { store('quality', s.quality); store('gl', null); reload(); } },
}, settings);
const controls = new Controls(hud.buttons, canvas); controls.sense = settings.sense; controls.onAny = () => sound.start();

async function set(): Promise<void> { world = new World(files.monster.slots, Number(q.get('seed')) || 1 + Math.floor(Math.random() * 9000)); await stage.build(world, files); rig = new Rig(stage, controls); director = new Director(stage, rig, sound, hud); hud.plates(); wasResult = false; }
async function again(): Promise<void> { busy = true; paused = false; sound.pause(false); sound.stop(); hud.phase('title'); await new Promise((r) => setTimeout(r, 60)); stage.clear(); await set(); busy = false; }

const ORDER: readonly Settings['quality'][] = ['verylow', 'low', 'medium', 'high'];
let last = 0, spare = 0, fps = 60, slowFor = 0, before = 0, useless = 0, fixed = false, aimIn = 0, seen = 0; let target: { p: V3; hot: boolean } | null = null; const V = new THREE.Vector3();
function advance(dt: number): void {
  let n = 0; spare += dt * world.slow; if (Math.abs(dt - STEP) < 0.0035 && world.slow === 1) spare = STEP; while (spare >= STEP * 0.999 && n < 4) { spare -= STEP; n++; controls.enabled = world.phase === 'play'; world.step(controls.read(STEP)); director.play(world); } if (n === 4) spare = 0;
  if (--aimIn < 0) { aimIn = 5; const me = world.me; const a = world.phase === 'play' && me.state === 'free' ? world.findAnchor(me, controls.yaw, controls.pitch) : null; target = a ? { p: a.p, hot: a.kind === 'plate' || a.kind === 'heart' } : null; }
  director.frame(world, dt); rig.update(world, dt); hud.phase(world.phase); if (world.phase === 'result' && !wasResult) { wasResult = true; controls.release(); hud.result(world); }
}
function frame(now: number): void {
  const raw = Math.min(0.25, (now - last) / 1000); last = now; if (busy) return; if (raw > 0) fps += (1 / Math.max(raw, 0.002) - fps) * 0.06; const dt = Math.min(raw, 0.066);
  if (!paused) { advance(dt); stage.tick(dt); } stage.draw(world, paused ? 0 : dt); hud.frame(world, stage.camera, V, fps, dt, target, !controls.touch); seen += raw; if (seen > 4 && store('boot')) store('boot', null);
  // too slow: first fewer pixels, then (only when nobody chose the picture by hand) a lighter picture for the next match
  // (fewer pixels that change nothing mean the phone itself holds the pace down, as in its low power mode: then the picture stays sharp)
  slowFor = fixed ? 0 : fps < 50 ? slowFor + raw : fps > 57 ? Math.min(0, slowFor) - raw : Math.max(0, slowFor - raw); if (slowFor > 1.6 && seen > 3) { slowFor = 0; useless = before && fps < before * 1.05 ? useless + 1 : 0; before = fps; if (useless > 1) { fixed = true; stage.relief(1); } else if (!stage.sharp && stage.detail > 0.56) stage.relief(stage.detail - 0.13); else if (fps < 40 && !chosen && settings.quality !== 'verylow') { store('auto', ORDER[ORDER.indexOf(settings.quality) - 1] ?? 'verylow'); if (world.phase === 'title') reload(); } } else if (slowFor < -14 && stage.detail < 1) { slowFor = -6; stage.relief(stage.detail + 0.08); }
}

async function boot(): Promise<void> {
  stage = new Stage(canvas, settings.quality, oldWay); stage.sharp = settings.sharp; files = await loadFiles('assets/', (a, b) => hud.loading(a, b)); await stage.start(() => { store('gl', '1'); reload(); }); if (stage.gpu) store('boot', 'gpu'); await set(); addEventListener('resize', () => stage.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) { store('boot', null); if (world.phase === 'play' && !hud.covered) hud.settings(true); else sound.pause(true); } else if (!paused) sound.pause(false); });
  if (q.get('hook') === '1') { hook(); return; } if (q.has('peek')) Object.assign(window, { peek: () => ({ phase: world.phase, clock: world.clock, me: { ...world.me.p }, st: world.me.state, yaw: controls.yaw, fps, input: { ...controls.input } }) }); busy = false; rig.update(world, 0.016); stage.draw(world, 0.016); hud.ready(); await stage.renderer.setAnimationLoop(frame);
}
/** For the checks in `tools/`: time moves only when the check says so. */
function hook(): void {
  let pilot: Bot | null = null;
  busy = false; hud.ready(); const live = (sec: number, input?: Partial<ReturnType<typeof idle>> | 'bot', every = 1): void => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { controls.enabled = false; const i0 = input === 'bot' ? (pilot ??= new Bot(world.me, new Rng(5))).step(world, STEP) : { ...idle(), yaw: controls.yaw, pitch: controls.pitch, ...input }; if (input === 'bot') { controls.yaw = i0.yaw; controls.pitch = i0.pitch; } world.step(i0); director.play(world); if (i % every === 0) { director.frame(world, STEP); rig.update(world, STEP); stage.tick(STEP); stage.sight.set(stage.camera); stage.people.update(world, STEP, world.now, stage.sight); } } hud.phase(world.phase); if (world.phase === 'result') hud.result(world); };
  const draw = (): void => { target = null; if (world.phase === 'play' && world.me.state === 'free') { const a = world.findAnchor(world.me, controls.yaw, controls.pitch); if (a) target = { p: a.p, hot: a.kind !== 'wall' }; } stage.draw(world, STEP); hud.frame(world, stage.camera, V, 60, STEP, target, false); };
  Object.assign(window, { enkaz: { V: THREE.Vector2, get w() { return world; }, s: stage, controls, hud, get rig() { return rig; }, live, draw, again, run: (sec: number) => live(sec, {}, 30), shot: (p: number[], t: number[], fov = 60) => { const c = stage.camera; c.fov = fov; c.updateProjectionMatrix(); c.position.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0); c.lookAt(t[0] ?? 0, t[1] ?? 0, t[2] ?? 0); stage.draw(world, STEP); } } }); document.title = 'ready';
}
boot().catch((e: unknown) => { console.error(e); if (!oldWay) { store('gl', '1'); if (!broke) { reload(); return; } } hud.broken(); });
