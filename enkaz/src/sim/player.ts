/** A person: running, jumping, the hook, the glider, holding on to the monster. The same code moves the player, the computer's people and, later, the server's. */
import { FLOOR, HALF, LEVELS, toCell } from './city.ts';
import { type V3, add, ahead, clamp, damp, dist, dot, len, lerp, mul, norm, set, sub, v3, wrap } from './math.ts';
import type { World } from './world.ts';

export type Input = { mx: number; my: number; yaw: number; pitch: number; hook: boolean; jump: boolean; act: boolean };
export const idle = (): Input => ({ mx: 0, my: 0, yaw: 0, pitch: 0, hook: false, jump: false, act: false });
export type State = 'free' | 'swing' | 'zip' | 'cling' | 'down';
export type Anchor = { kind: 'wall' | 'plate' | 'heart' | 'body'; p: V3; chunk: number; index: number; local: V3 };
export const G = 26, RUN = 11.5, JUMP = 13.5, REACH = 92, R = 0.55, TALL = 1.8, FASTEST = 64;

export class Player {
  readonly id: number; name: string; human: boolean;
  p = v3(0, 40, 0); v = v3(); yaw = 0; state: State = 'free'; ground = false; air = 0; glide = false; wall = 0; wallN = v3();
  hook: Anchor | null = null; rope = 0; ropeOut = 0; hp = 3; heal = 0; safe = 0; downFor = 0; carry = false; score = 0; ripped = 0; falls = 0; aimed: Anchor | null = null; ride = 0; cheer = false;
  private was = { hook: false, jump: false, act: false };

  constructor(id: number, name: string, human: boolean) { this.id = id; this.name = name; this.human = human; }
  get speed(): number { return len(this.v); }
  get hand(): V3 { return v3(this.p.x, this.p.y + 1.7, this.p.z); }

  hurt(w: World, away: V3, power: number): void {
    if (this.safe > 0 || this.state === 'down' || w.phase !== 'play') return;
    this.hp--; this.safe = 2.2; this.state = 'free'; this.hook = null; this.ground = false; this.p.y += 0.3; this.v = add(mul(norm(v3(away.x, 0, away.z)), power), v3(0, power * 0.62, 0));
    w.tell({ t: 'hurt', who: this.id }); if (this.hp <= 0) { this.state = 'down'; this.downFor = 3; this.falls++; this.carry = false; w.tell({ t: 'down', who: this.id }); }
  }

  step(w: World, i: Input, dt: number): void {
    const press = { hook: i.hook && !this.was.hook, jump: i.jump && !this.was.jump, act: i.act && !this.was.act }; this.was = { hook: i.hook, jump: i.jump, act: i.act };
    this.safe = Math.max(0, this.safe - dt); this.heal = this.hp < 3 ? this.heal + dt : 0; if (this.heal > 14) { this.heal = 0; this.hp++; }
    if (this.state === 'down') { this.v.y -= G * dt; this.move(w, dt); this.downFor -= dt; if (this.downFor <= 0) w.respawn(this); return; }
    const f = ahead(i.yaw), wish = v3(f.x * i.my - f.z * i.mx, 0, f.z * i.my + f.x * i.mx); const push = Math.min(1, len(wish));
    if (press.act && this.carry) w.hurl(this);
    if (press.hook) this.fire(w, i);

    if (this.state === 'cling') { this.cling(w, i, dt, press.jump); return; }
    if (this.state === 'zip') { this.zip(w, i, dt); return; }
    if (this.state === 'swing' && (!i.hook || !this.hook || (this.hook.kind === 'wall' && !w.city.alive[this.hook.chunk]))) this.letGo(w, i.hook ? false : true);

    this.glide = !this.ground && this.state === 'free' && i.jump && this.air > 0.28 && this.v.y < 2 && this.wall <= 0;
    if (this.ground) {
      const k = 1 - Math.exp(-(push > 0.1 ? 9 : 11) * dt); this.v.x += (wish.x * RUN - this.v.x) * k; this.v.z += (wish.z * RUN - this.v.z) * k;
      if (press.jump) { this.v.y = JUMP; this.ground = false; this.air = 0; w.tell({ t: 'jump', who: this.id }); }
    } else {
      const acc = this.state === 'swing' ? 15 : this.glide ? 26 : 13; const h = Math.hypot(this.v.x, this.v.z), along = h > 0.1 ? (this.v.x * wish.x + this.v.z * wish.z) / h : 0; const cap = this.glide ? 27 : this.state === 'swing' ? 48 : 17;
      if (h < cap || along < 0) { this.v.x += wish.x * acc * dt; this.v.z += wish.z * acc * dt; } else { const sx = wish.x - (this.v.x / h) * along, sz = wish.z - (this.v.z / h) * along; this.v.x += sx * acc * dt; this.v.z += sz * acc * dt; }
      this.v.y -= G * dt; if (this.glide) { this.v.y = Math.max(this.v.y, damp(this.v.y, -4.2, 5, dt)); if (h > 27) { const k = Math.exp(-0.5 * dt); this.v.x *= k; this.v.z *= k; } }
      if (this.wall > 0) { this.wall -= dt; if (push > 0.3 && dot(wish, this.wallN) < -0.2) this.v.y = Math.max(this.v.y, 10.5); else this.wall = 0; if (press.jump) { this.v = add(mul(this.wallN, 12), v3(0, 14, 0)); this.wall = 0; w.tell({ t: 'jump', who: this.id }); } }
    }
    if (this.state === 'swing' && this.hook) this.swing(w, dt);
    const sp = len(this.v); if (sp > FASTEST) this.v = mul(this.v, FASTEST / sp);
    this.move(w, dt); this.bump(w, dt);
    const hs = Math.hypot(this.v.x, this.v.z); if (hs > 1.2) this.yaw = wrap(this.yaw + wrap(Math.atan2(this.v.x, this.v.z) - this.yaw) * Math.min(1, dt * 10)); else if (push > 0.2) this.yaw = Math.atan2(wish.x, wish.z);
    this.air = this.ground ? 0 : this.air + dt; this.ropeOut = this.state === 'swing' ? Math.min(1, this.ropeOut + dt * 7) : 0;
  }

  private fire(w: World, i: Input): void {
    if (this.state === 'cling') return; const a = w.findAnchor(this, i.yaw, i.pitch); if (!a) { w.tell({ t: 'miss', who: this.id }); return; }
    this.hook = a; this.ropeOut = 0; this.glide = false; this.wall = 0;
    if (a.kind === 'plate' || a.kind === 'heart') { this.state = 'zip'; w.tell({ t: 'latched', who: this.id, what: a.kind }); return; }
    this.state = 'swing'; this.rope = dist(this.hand, a.p) * 0.96; if (this.ground) { this.v.y = Math.max(this.v.y, 10); this.ground = false; }
    w.tell({ t: 'latched', who: this.id, what: 'wall' });
  }
  private letGo(w: World, boost: boolean): void { if (boost) { const s = len(this.v); if (s > 8) this.v = add(mul(this.v, 1.1), v3(0, 5.5, 0)); w.tell({ t: 'let', who: this.id, speed: s }); } this.state = 'free'; this.hook = null; this.air = 0.3; }

  private swing(w: World, dt: number): void {
    const h = this.hook as Anchor; if (h.kind === 'body') { const q = w.monster.pose.point(h.index, h.local); set(h.p, q.x, q.y, q.z); }
    // the rope never lets the swing touch the street
    const room = h.p.y - 4.5; this.rope = Math.max(9, Math.min(this.rope - dt * 5, Math.max(9, room)));
    const d = sub(this.hand, h.p), l = len(d);
    if (l > this.rope) { const n = mul(d, 1 / l), out = dot(this.v, n); if (out > 0) { const before = len(this.v); this.v = sub(this.v, mul(n, out)); const after = len(this.v); if (after > 1) this.v = mul(this.v, lerp(after, before, 0.85) / after); } const pull = Math.min((l - this.rope) * 7, 26); this.v = sub(this.v, mul(n, pull * dt * 6)); }
    const s = Math.hypot(this.v.x, this.v.z); if (s > 3 && s < 40) { const k = 1 + dt * 0.28; this.v.x *= k; this.v.z *= k; }
  }

  private zip(w: World, i: Input, dt: number): void {
    const h = this.hook as Anchor; const goal = h.kind === 'heart' ? w.monster.heartAt() : w.monster.plateAt(h.index); set(h.p, goal.x, goal.y, goal.z); this.ropeOut = Math.min(1, this.ropeOut + dt * 6);
    if (h.kind === 'plate' && !w.monster.plates[h.index]?.alive) { this.state = 'free'; this.hook = null; return; }
    const d = sub(goal, this.hand), l = len(d); const want = mul(norm(d), Math.min(58, 26 + l)); const k = 1 - Math.exp(-6 * dt); this.v = add(this.v, mul(sub(want, this.v), k)); this.p = add(this.p, mul(this.v, dt)); this.yaw = Math.atan2(d.x, d.z);
    if (!i.hook && l > 14) { this.letGo(w, true); return; }
    if (l < 2.6) { this.state = 'cling'; this.ride = 0; this.v = v3(); }
  }

  private cling(w: World, i: Input, dt: number, jump: boolean): void {
    const h = this.hook as Anchor, m = w.monster; this.ride += dt; this.ropeOut = 1; const heart = h.kind === 'heart'; const pl = heart ? null : m.plates[h.index]; if (!heart && !pl) return;
    const at = heart ? m.heartAt() : m.plateAt(h.index), n = heart ? ahead(m.yaw) : m.pose.dir((pl as { bone: number }).bone, (pl as { n: V3 }).n); set(h.p, at.x, at.y, at.z);
    const stand = add(at, mul(n, heart ? 0.13 * m.h : 0.9)); const goal = v3(stand.x, stand.y - 1.1, stand.z); const k = 1 - Math.exp(-18 * dt); const was = this.p; this.p = add(this.p, mul(sub(goal, this.p), k)); this.v = mul(sub(this.p, was), 1 / dt); this.yaw = Math.atan2(-n.x, -n.z);
    if (heart ? m.act !== 'open' : !(pl as { alive: boolean }).alive) { this.off(w, n); return; }
    if (i.act || i.hook) { if (heart) w.tearHeart(this, dt); else w.ripPlate(this, h.index, dt); }
    if (jump && this.ride > 0.2) this.off(w, n);
  }
  off(w: World, n: V3): void { this.state = 'free'; this.hook = null; this.air = 0.3; this.v = add(mul(n, 13), v3(0, 19, 0)); this.safe = Math.max(this.safe, 0.6); w.tell({ t: 'jump', who: this.id }); }

  /** Moves and keeps out of buildings: a person is a box of 1.1 x 1.8 x 1.1 metres. */
  private move(w: World, dt: number): void {
    const c = w.city, sp = len(this.v), n = Math.max(1, Math.ceil((sp * dt) / 0.5)), q = dt / n; const wasAir = !this.ground, vy = this.v.y; let hitWall = false; this.ground = false;
    for (let s = 0; s < n; s++) {
      this.p.x += this.v.x * q; if (this.inside(c, this.p)) { const top = this.ledge(c); if (top > 0) this.p.y = top; else { this.p.x -= this.v.x * q; set(this.wallN, this.v.x > 0 ? -1 : 1, 0, 0); this.v.x = 0; hitWall = true; } }
      this.p.z += this.v.z * q; if (this.inside(c, this.p)) { const top = this.ledge(c); if (top > 0) this.p.y = top; else { this.p.z -= this.v.z * q; set(this.wallN, 0, 0, this.v.z > 0 ? -1 : 1); this.v.z = 0; hitWall = true; } }
      this.p.y += this.v.y * q; if (this.p.y <= 0) { this.p.y = 0; this.v.y = 0; this.ground = true; }
      else if (this.inside(c, this.p)) { if (this.v.y <= 0) { this.p.y = (Math.floor(this.p.y / FLOOR) + 1) * FLOOR + 0.001; if (this.inside(c, this.p)) this.p.y += FLOOR; this.ground = true; } else this.p.y -= this.v.y * q; this.v.y = 0; }
    }
    if (hitWall && !this.ground && this.wall <= 0 && this.state !== 'down' && vy > -26) this.wall = 1.25;
    if (this.ground && wasAir && vy < -9) w.tell({ t: 'land', who: this.id, speed: -vy }); if (this.ground) { this.wall = 0; if (this.state === 'swing' && vy < -3) this.v.y = 3; }
    const edge = HALF - 3, r = Math.max(Math.abs(this.p.x), Math.abs(this.p.z)); if (r > edge) { this.v.x -= Math.sign(this.p.x) * (Math.abs(this.p.x) > edge ? 40 * dt : 0); this.v.z -= Math.sign(this.p.z) * (Math.abs(this.p.z) > edge ? 40 * dt : 0); this.p.x = clamp(this.p.x, -edge - 9, edge + 9); this.p.z = clamp(this.p.z, -edge - 9, edge + 9); }
  }
  private inside(c: World['city'], p: V3): boolean {
    const l0 = Math.floor((p.y + 0.02) / FLOOR), l1 = Math.floor((p.y + TALL) / FLOOR); if (l0 >= LEVELS) return false;
    for (const x of [p.x - R, p.x + R]) for (const z of [p.z - R, p.z + R]) { const i = toCell(x), k = toCell(z); if (c.chunkAt(i, k, l0) >= 0 || (l1 !== l0 && c.chunkAt(i, k, l1) >= 0)) return true; }
    return false;
  }
  /** Close to the top edge of a wall the person pulls themselves up. */
  private ledge(c: World['city']): number { const top = (Math.floor((this.p.y + 0.02) / FLOOR) + 1) * FLOOR; if (top - this.p.y > 1.7) return 0; const q = v3(this.p.x, top + 0.02, this.p.z); return this.inside(c, q) ? 0 : top + 0.02; }

  private bump(w: World, dt: number): void {
    const m = w.monster; if (m.act === 'dead') return; const t = m.touch(v3(this.p.x, this.p.y + 0.9, this.p.z), 0.7); if (!t) return;
    this.p = add(this.p, mul(t.n, t.deep)); const into = dot(this.v, t.n); if (into < 0) this.v = sub(this.v, mul(t.n, into * 1.05)); if (t.n.y > 0.45) { this.ground = true; const f = ahead(m.yaw); this.p.x += f.x * m.speed * dt; this.p.z += f.z * m.speed * dt; if (this.v.y < 0) this.v.y = 0; }
  }
}

