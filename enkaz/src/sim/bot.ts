/** The computer's people. They get no favours: they press the same buttons, only a little later than they could. */
import { type Input, type Player, idle } from './player.ts';
import { type Rng, type V3, add, clamp, flat, sub, v3, wrap } from './math.ts';
import type { World } from './world.ts';

export class Bot {
  readonly input: Input = idle(); private goal: V3 = v3(); private think = 0; private hold = 0; private wait = 0; private round: number; private brave: number; private rest = 0; private last = v3(); private stuck = 0;
  private readonly me: Player; private readonly r: Rng;
  constructor(me: Player, r: Rng) { this.me = me; this.r = r; this.round = r.range(0, 6.28); this.brave = r.range(0.4, 1); this.think = r.range(0, 1); }

  step(w: World, dt: number): Input {
    const me = this.me, m = w.monster, i = this.input; this.think -= dt; this.rest -= dt; i.act = false;
    if (me.state === 'cling') { i.hook = true; i.jump = me.ride > 3.5 + this.brave * 3; i.act = true; this.hold = 0; if (i.jump) this.rest = this.r.range(9, 20); return i; }
    if (this.think <= 0) {
      this.think = this.r.range(1.2, 2.6); this.round += this.r.range(0.25, 0.8); const far = clamp(m.h * 1.25, 34, 90) * this.r.range(0.8, 1.3); this.goal = v3(m.p.x + Math.sin(this.round) * far, clamp(m.h * 0.7, 24, 75), m.p.z + Math.cos(this.round) * far);
      this.stuck = flat(this.last, me.p) < 4 ? this.stuck + 1 : 0; this.last = { ...me.p }; if (me.carry && flat(me.p, m.p) < 120) i.act = true;
    }
    const attack = w.phase === 'play' && this.rest <= 0 && me.hp > 1 && flat(me.p, m.p) < 85 && (m.act === 'walk' || m.act === 'eat' || m.act === 'open' || m.act === 'stagger');
    let to = this.goal; let hot = -1;
    if (attack) { if (m.act === 'open') to = m.heartAt(); else { let best = 1e9; m.plates.forEach((p, n) => { if (!p.alive) return; const q = m.plateAt(n), d = Math.hypot(q.x - me.p.x, q.y - me.p.y, q.z - me.p.z); if (d < best && w.city.clear(add(me.hand, v3(0, 0.3, 0)), q, 2)) { best = d; hot = n; to = q; } }); if (hot < 0) to = this.goal; } }
    const d = sub(to, me.p), want = Math.atan2(d.x, d.z) + (this.stuck > 1 ? 1.4 : 0); i.yaw = wrap(i.yaw + clamp(wrap(want - i.yaw), -4 * dt, 4 * dt)); i.my = 1; i.mx = 0;
    i.pitch = hot >= 0 || (attack && m.act === 'open') ? Math.atan2(d.y, Math.hypot(d.x, d.z)) : 0.42;
    this.wait -= dt; i.jump = me.ground ? this.wait < 0 : me.v.y < -9 && me.p.y > 14 && !i.hook && this.hold <= 0 && this.brave > 0.7; if (me.ground && this.wait < 0) this.wait = this.r.range(0.25, 0.7);
    if (this.hold > 0) { this.hold -= dt; i.hook = true; if (me.state === 'swing' && me.v.y > 9 && this.hold < 1.6 && me.p.y > 10) this.hold = 0; if (this.hold <= 0) this.wait = this.r.range(0.18, 0.5); } else { i.hook = false; if (this.wait <= 0 && !me.ground && (me.v.y < 1 || hot >= 0)) this.hold = me.state === 'free' ? this.r.range(1.3, 2.6) : 0.4; }
    if (this.hold > 0 && (hot >= 0 || (attack && m.act === 'open'))) this.hold = Math.max(this.hold, 1.2);
    return i;
  }
}

