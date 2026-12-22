/**
 * Fingers, mouse, keys and gamepad become one `Input`. Left half: a joystick that appears under the thumb. Right half: looking around.
 * The buttons can be held and dragged at once, so one thumb swings and steers.
 */
import { type Input, idle } from '../sim/player.ts';
import { clamp } from '../sim/math.ts';

export type Buttons = { hook: HTMLElement; jump: HTMLElement; act: HTMLElement; stick: HTMLElement; knob: HTMLElement; area: HTMLElement };
type Finger = { kind: 'stick' | 'look' | 'hook' | 'jump' | 'act'; x: number; y: number; ox: number; oy: number };
export class Controls {
  readonly input: Input = idle(); yaw = 0; pitch = 0.05; sinceLook = 9; enabled = false; sense = 1; touch = matchMedia('(pointer: coarse)').matches; private readonly fingers = new Map<number, Finger>(); private readonly keys = new Set<string>(); private mouse = { hook: false, act: false }; private readonly b: Buttons; onAny: (() => void) | null = null;
  constructor(b: Buttons, canvas: HTMLElement) {
    this.b = b; const kindOf = (e: PointerEvent): Finger['kind'] => { const t = e.target as Node; for (const k of ['hook', 'jump', 'act'] as const) if (b[k].contains(t)) return k; return e.clientX < innerWidth * 0.42 ? 'stick' : 'look'; };
    b.area.addEventListener('pointerdown', (e) => { this.onAny?.(); if (!this.enabled) return; e.preventDefault(); if (e.pointerType === 'mouse') { if (document.pointerLockElement) { if (e.button === 0) this.mouse.hook = true; else this.mouse.act = true; } else void (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => { this.mouse.hook = false; }); return; } this.touch = true; const kind = kindOf(e); if (kind === 'stick' && [...this.fingers.values()].some((f) => f.kind === 'stick')) return; this.fingers.set(e.pointerId, { kind, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY }); this.show(); });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { if (this.enabled && document.pointerLockElement) this.look(e.movementX, e.movementY, 0.0022); return; } const f = this.fingers.get(e.pointerId); if (!f) return; if (f.kind !== 'stick') this.look(e.clientX - f.x, e.clientY - f.y, 0.0052); f.x = e.clientX; f.y = e.clientY; this.show(); });
    const up = (e: PointerEvent): void => { if (e.pointerType === 'mouse') { if (e.button === 0) this.mouse.hook = false; else this.mouse.act = false; return; } if (this.fingers.delete(e.pointerId)) this.show(); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; this.keys.add(e.code); this.onAny?.(); if (this.enabled && ['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); }); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.fingers.clear(); this.mouse = { hook: false, act: false }; this.show(); }); addEventListener('contextmenu', (e) => e.preventDefault());
    for (const n of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) b.area.addEventListener(n, (e) => { if (this.enabled && !(e.target as Element).closest('button')) e.preventDefault(); }, { passive: false });
  }
  private look(dx: number, dy: number, k: number): void { this.yaw -= dx * k * this.sense; this.pitch = clamp(this.pitch - dy * k * this.sense * 0.85, -1.15, 1.25); this.sinceLook = 0; }
  private show(): void { const l = [...this.fingers.values()], s = l.find((f) => f.kind === 'stick'); this.b.stick.classList.toggle('on', !!s); if (s) { const d = Math.hypot(s.x - s.ox, s.y - s.oy), k = Math.min(1, 52 / Math.max(1, d)); this.b.stick.style.transform = `translate(${s.ox}px,${s.oy}px)`; this.b.knob.style.transform = `translate(${(s.x - s.ox) * k}px,${(s.y - s.oy) * k}px)`; } for (const k of ['hook', 'jump', 'act'] as const) this.b[k].classList.toggle('down', l.some((f) => f.kind === k)); }
  release(): void { this.fingers.clear(); this.keys.clear(); this.mouse = { hook: false, act: false }; this.show(); if (document.pointerLockElement) document.exitPointerLock(); }
  read(dt: number): Input {
    const i = this.input, K = this.keys, l = [...this.fingers.values()]; let x = 0, y = 0; const s = l.find((f) => f.kind === 'stick'); if (s) { const dx = (s.x - s.ox) / 48, dy = (s.y - s.oy) / 48, d = Math.hypot(dx, dy), k = d > 1 ? 1 / d : d < 0.14 ? 0 : 1; x = dx * k; y = -dy * k; } x += (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0); y += (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    let hook = this.mouse.hook || K.has('ShiftLeft') || K.has('KeyF') || l.some((f) => f.kind === 'hook'), jump = K.has('Space') || l.some((f) => f.kind === 'jump'), act = this.mouse.act || K.has('KeyE') || l.some((f) => f.kind === 'act');
    const pad = navigator.getGamepads?.().find((p) => p?.connected); if (pad) { const a = (n: number): number => { const v = pad.axes[n] ?? 0; return Math.abs(v) < 0.16 ? 0 : v; }, on = (n: number): boolean => pad.buttons[n]?.pressed === true; x += a(0); y -= a(1); if (a(2) || a(3)) this.look(a(2) * dt * 1000, a(3) * dt * 800, 0.0028); hook ||= on(7) || on(5); jump ||= on(0); act ||= on(2) || on(6); }
    const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } this.sinceLook += dt; const on = this.enabled ? 1 : 0; i.mx = x * on; i.my = y * on; i.hook = hook && this.enabled; i.jump = jump && this.enabled; i.act = act && this.enabled; i.yaw = this.yaw; i.pitch = this.pitch; return i;
  }
}
