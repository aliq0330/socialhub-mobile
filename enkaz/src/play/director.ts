/** Turns what happened in the simulation into dust, light, shaking, sound and words. */
import type { Sound } from '../audio/sound.ts';
import type { Hud } from '../ui/hud.ts';
import type { Stage } from '../render/stage.ts';
import { type V3, add, clamp, dist, flat, mul, norm, sub, v3 } from '../sim/math.ts';
import type { GameEvent } from '../sim/events.ts';
import type { World } from '../sim/world.ts';
import { NEON } from '../render/city.ts';
import type { Rig } from './camera.ts';

const R = (a: number, b: number): number => a + (b - a) * Math.random(); const FIRE = [6, 1.9, 0.35] as const, HOT = [9, 5, 2] as const, CYAN = [1.2, 5.5, 5] as const;
export class Director {
  private trail = 0; private budget = 0; private wind = 0; private readonly s: Stage; private readonly rig: Rig; private readonly a: Sound; private readonly h: Hud; hurt = 0;
  constructor(s: Stage, rig: Rig, a: Sound, h: Hud) { this.s = s; this.rig = rig; this.a = a; this.h = h; s.sky.onThunder = (d, k) => a.thunder(d, k); }
  private near(p: V3, r: number): number { const c = this.s.camera.position; return clamp(1 - Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) / r, 0, 1); }
  play(w: World): void { this.budget = 14; for (const e of w.events) this.one(w, e); w.events.length = 0; }

  private one(w: World, e: GameEvent): void {
    const d = this.s.dust, a = this.a, h = this.h, me = w.me, m = w.monster, mine = 'who' in e && e.who === 0; const who = (n: number): V3 => (w.people[n] as { p: V3 }).p;
    switch (e.t) {
      case 'step': { const k = 0.25 + e.power * 0.75; d.stomp(e.p, k * 0.75); if (k > 0.45) d.ring(e.p, 12 + 26 * k, 0.35 * k, 0.6); this.rig.shake(this.near(e.p, 120 + m.h) * (0.1 + 0.3 * k)); a.step(e.p, k); break; }
      case 'slam': d.stomp(e.p, 1.1); d.stomp(e.p, 0.5); d.ring(e.p, 26 + m.h * 0.95, 1.5, 1); d.burst(v3(e.p.x, 1.5, e.p.z), 120, 42, FIRE, 1.1, 0.3); this.s.shock(v3(e.p.x, 2, e.p.z), 1); this.rig.shake(0.35 + 0.6 * this.near(e.p, 220)); a.slam(e.p); break;
      case 'roar': this.s.shock(e.p, e.long ? 1.4 : 0.9); this.rig.shake(this.near(e.p, 320) * (e.long ? 0.75 : 0.5)); for (let i = 0; i < 40; i++) { const f = add(mul(norm(sub(m.aim, e.p)), R(10, 34)), v3(R(-7, 7), R(-4, 8), R(-7, 7))); d.spark(e.p, f, R(0.6, 1.6), R(0.2, 0.6), FIRE, 4, 1.2, 0.04, 6); } a.roar(e.p, m.h, e.long); if (e.long && w.phase === 'intro') h.name(); break;
      case 'stagger': d.burst(e.p, 60, 26, FIRE); this.rig.shake(0.3); a.groan(e.p, m.h); if (w.phase === 'play') h.say('stagger', 1.6); break;
      case 'tear': if (this.budget-- > 0) { d.crumble(e.p, 0.8 * (0.35 + this.near(e.p, 260)), 0.6); if (Math.random() < 0.35) d.burst(e.p, 10, 13, [1.4, 2.6, 5], 0.5, 0.12); a.crack(e.p, 0.5); } break;
      case 'crash': if (this.budget-- > 0) { d.crumble(e.p, Math.min(2, e.big) * (0.4 + this.near(e.p, 260))); a.crack(e.p, 0.6 + e.big * 0.4); if (e.big > 1.5) { this.rig.shake(this.near(e.p, 90) * 0.7); d.burst(e.p, 40, 24, FIRE); a.boom(e.p, 0.7); } } break;
      case 'topple': a.topple(e.p, e.count); if (this.near(e.p, 280) > 0.25 && e.count > 8 && w.phase === 'play') h.say('topple', 1.4); break;
      case 'landed': { const n = clamp(e.big, 1, 14); for (let i = 0; i < 5 + n; i++) d.puff(add(e.p, v3(R(-9, 9), R(0, 5), R(-9, 9))), v3(R(-15, 15), R(1, 7), R(-15, 15)), R(3, 6.5), R(5, 9), R(20, 38), [0.5, 0.47, 0.45], R(0.35, 0.6)); d.stomp(e.p, 0.8); this.rig.shake(this.near(e.p, 190) * 0.85); a.boom(e.p, 1); break; }
      case 'charge': a.charge(m.mouth()); if (flat(me.p, m.p) < 200) h.say('beam', 1.5, true); break;
      case 'beam': a.beam(e.on, e.on ? m.mouth() : null); if (e.on) this.rig.shake(0.3); break;
      case 'cut': d.burst(e.p, 16, 26, HOT, 0.9, 0.26); d.puff(e.p, v3(R(-3, 3), R(3, 9), R(-3, 3)), R(1.2, 2.4), 3, R(9, 15), [0.4, 0.36, 0.34], 0.45, 1); this.rig.shake(this.near(e.p, 70) * 0.12); break;
      case 'throw': a.whoosh(e.p, 1); if (flat(me.p, m.p) < 220) h.say('throw', 1.2, true); break;
      case 'grab': h.say(e.what, 3); this.rig.shake(0.5); a.metal(m.p, 1.2); a.braam(); d.burst(v3(m.p.x, m.h * 0.5, m.p.z), 90, 30, [4, 3, 1.4], 1.4, 0.3); break;
      case 'latched': { const p = (w.people[e.who] as { hook: { p: V3 } | null }).hook?.p; if (p) { d.burst(p, mine ? 14 : 5, 9, NEON[(e.who * 5 + 1) % 6] as readonly [number, number, number], 0.4, 0.14); if (mine) { a.hook(e.what !== 'wall'); this.rig.punch(e.what === 'wall' ? 2.5 : 7); h.done('swing'); if (e.what !== 'wall') h.done('zip'); } } break; }
      case 'miss': if (mine) { a.miss(); h.pulse(); } break;
      case 'let': if (mine && e.speed > 18) { a.whoosh(who(0), 0.5); this.rig.punch(4); h.done('let'); } break;
      case 'jump': if (mine) a.jump(); break;
      case 'land': { const k = clamp(e.speed / 40, 0.1, 1); if (mine) { this.rig.land(k * 1.5); a.land(k); } if (k > 0.35) for (let i = 0; i < 7; i++) { const g = (i / 7) * 6.283; d.puff(add(who(e.who), v3(0, 0.3, 0)), v3(Math.sin(g) * 6, 0.6, Math.cos(g) * 6), 0.7, 0.8, 3.2, [0.5, 0.52, 0.56], 0.3); } break; }
      case 'ripped': { d.burst(e.p, 170, 40, FIRE, 1.4, 0.42); d.burst(e.p, 60, 26, CYAN, 0.8, 0.24); d.crumble(e.p, 2.4); this.s.shock(e.p, 1.1); this.rig.shake(mine ? 0.7 : 0.25 + 0.3 * this.near(e.p, 160)); a.rip(e.p); if (mine) { h.big('ripped', e.left); h.done('rip'); h.hint('hurl', 5); } else h.feed(e.who, 'ripped'); h.plates(); break; }
      case 'healed': h.plates(); if (w.phase === 'play') a.stone(m.plateAt(e.plate)); break;
      case 'open': h.big('open'); a.braam(); a.open(); this.s.shock(m.heartAt(), 1.3); d.burst(m.heartAt(), 160, 46, HOT, 1.6, 0.4); h.hint('heart', 10); break;
      case 'hurt': if (mine) { this.hurt = 1; this.rig.shake(0.8); a.hurt(); navigator.vibrate?.(60); } break;
      case 'down': if (mine) { h.say('down', 2.6, true); a.down(); } break;
      case 'back': if (mine) { h.say('back', 1.6); this.rig.reset(); } break;
      case 'hurl': if (mine) { a.whoosh(who(0), 1.2); h.done('hurl'); } break;
      case 'struck': d.burst(e.p, 150, 38, FIRE, 1.2, 0.36); d.crumble(e.p, 2); this.s.shock(e.p, 1); a.boom(e.p, 0.9); break;
      case 'impact': d.stomp(e.p, 1.3); d.stomp(e.p, 0.7); d.ring(e.p, 70, 2, 1); d.burst(v3(e.p.x, 1, e.p.z), 420, 52, HOT, 1.8, 0.4); this.s.shock(v3(e.p.x, 3, e.p.z), 1.7); this.rig.shake(1); this.s.sky.strike(1.3); a.impact(e.p); break;
      case 'born': a.drone(); break;
      case 'fight': h.start(); a.fight(); break;
      case 'won': h.big('won', e.who); this.s.shock(m.heartAt(), 1.6); d.burst(m.heartAt(), 380, 60, HOT, 2.2, 0.5); this.rig.shake(1); a.won(); break;
      case 'lost': h.big('lost'); a.lost(); break;
      case 'boom': d.burst(e.p, 900, 82, HOT, 2.6, 0.62); d.burst(e.p, 420, 46, FIRE, 3.2, 0.5); for (let i = 0; i < 34; i++) { const g = R(0, 6.283), s = R(8, 32); d.puff(add(e.p, v3(R(-8, 8), R(-8, 8), R(-8, 8))), v3(Math.sin(g) * s, R(-4, 22), Math.cos(g) * s), R(3, 7), 8, R(26, 52), [0.5, 0.44, 0.4], R(0.4, 0.65), 1); } d.ring(v3(m.p.x, 0, m.p.z), 190, 0.9, 1); this.s.shock(e.p, 2.2); this.s.sky.strike(1.6); this.rig.shake(1); a.explode(e.p); break;
      default: break;
    }
  }
  /** What goes on all the time: the falling star, sparks from a held plate, wind, the pulse of the picture. */
  frame(w: World, dt: number): void {
    const d = this.s.dust, me = w.me, m = w.monster; this.trail -= dt; const t = w.clock; if (w.phase === 'intro' && t < 2) { const k = 1 - t / 2, p = v3(w.start.x - 95 * k, 1 + 290 * k, w.start.z - 190 * k); this.s.meteor = p; for (let i = 0; i < 9; i++) d.spark(add(p, v3(R(-1.5, 1.5), R(-1.5, 1.5), R(-1.5, 1.5))), v3(R(-6, 6), R(6, 26), R(2, 16)), R(0.7, 1.9), R(0.5, 1.5), FIRE, 2, 1, 0.03, 4); if (this.trail < 0) { this.trail = 0.05; d.puff(p, v3(R(-2, 2), R(2, 6), R(0, 4)), 3.5, 3, 16, [0.45, 0.38, 0.34], 0.4, 1); } } else this.s.meteor = null;
    w.people.forEach((p, i) => { if (p.state === 'cling' && Math.random() < (i ? 0.18 : 0.7)) { const q = p.hook?.p; if (q) d.spark(q, v3(R(-9, 9), R(-2, 13), R(-9, 9)), R(0.3, 0.8), R(0.1, 0.24), Math.random() < 0.5 ? FIRE : CYAN, 16, 0.6); } if (p.ground && p.speed > 9 && Math.random() < 0.3 && dist(p.p, m.p) < 200) d.spark(add(p.p, v3(R(-0.2, 0.2), 0.05, R(-0.2, 0.2))), v3(R(-2, 2), R(1.5, 3.5), R(-2, 2)), 0.3, 0.05, [0.5, 0.65, 0.85], 12, 0.4); });
    if (m.act === 'open' && Math.random() < 0.8) d.spark(m.heartAt(), v3(R(-22, 22), R(-3, 26), R(-22, 22)), R(0.6, 1.5), R(0.2, 0.5), HOT, 9, 0.6); if (m.act === 'beam' && m.at < 1.35) { const o = m.mouth(); for (let i = 0; i < 4; i++) { const q = norm(v3(R(-1, 1), R(-1, 1), R(-1, 1))), r = m.s * R(1.2, 2.6); d.spark(add(o, mul(q, r)), mul(q, -r * 2.4), 0.45, R(0.15, 0.4), HOT, 0, 0.2, 0.05, 0); } }
    this.hurt = Math.max(0, this.hurt - dt * 1.5); this.s.uHurt.value = Math.max(this.hurt, me.hp === 1 && w.phase === 'play' ? 0.24 + 0.1 * Math.sin(w.now * 5) : 0); this.s.uCold.value += ((me.state === 'down' ? 0.85 : 0) - this.s.uCold.value) * Math.min(1, dt * 4); this.wind += (clamp((me.speed - 8) / 45, 0, 1) - this.wind) * Math.min(1, dt * 5); this.a.frame(w, w.phase === 'play' ? this.wind : 0, this.s.camera, dt);
  }
}
