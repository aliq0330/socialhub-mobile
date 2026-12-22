/** One match: the city, the monster, the people and everything that happens between them, in fixed steps of 1/60 s. */
import { Bot } from './bot.ts';
import { type Building, City, FLOOR, cellX } from './city.ts';
import type { GameEvent } from './events.ts';
import { HEART, HEIGHT0, HEIGHT1, MOUTH, Monster } from './monster.ts';
import { type Q4, type V3, Rng, add, ahead, clamp, cross, damp, dist, dot, flat, len, mul, norm, q4, qaxis, qrot, segment, smooth, sub, v3 } from './math.ts';
import { type Anchor, type Input, Player, REACH, idle } from './player.ts';
import { GRAVITY, Rubble } from './rubble.ts';
import { BONE, HULL, type SlotDef } from './skeleton.ts';

export const STEP = 1 / 60, MATCH = 300, INTRO = 10, OPEN_FOR = 24, PEOPLE = 12, GROUPS = 6;
export const NAMES = ['Deniz', 'Ada', 'Kaan', 'Mira', 'Efe', 'Lara', 'Can', 'Ece', 'Nil', 'Toprak', 'Duru'];
/** A part of a building that tips over as one piece. */
export type Fall = { live: boolean; chunks: number[]; pivot: V3; axis: V3; angle: number; turn: number; sink: number; q: Q4; t: V3; height: number; age: number };
type Shot = { n: number; at: V3; when: number; from: number };
type Wave = { p: V3; r: number; max: number; hit: Set<number> };
export type Phase = 'title' | 'intro' | 'play' | 'finale' | 'result';
export const LAND = { crane: { bone: BONE.foreR as number, after: 40 }, clock: { bone: BONE.chest as number, after: 95 }, train: { bone: BONE.tail1 as number, after: 150 } } as const;

export class World {
  readonly city: City; readonly rng: Rng; readonly monster: Monster; readonly rubble: Rubble; readonly people: Player[] = []; private bots: (Bot | null)[] = [];
  readonly falls: Fall[] = Array.from({ length: GROUPS }, () => ({ live: false, chunks: [], pivot: v3(), axis: v3(1), angle: 0, turn: 0, sink: 0, q: q4(), t: v3(), height: 1, age: 0 }));
  now = 0; phase: Phase = 'title'; clock = 0; events: GameEvent[] = []; changed: number[] = []; beam: { on: boolean; a: V3; b: V3 } = { on: false, a: v3(), b: v3() }; winner = -1; won = false; ended = 0; eaten = 0; slow = 1;
  props = { gone: [] as number[] }; private shots: Shot[] = []; private waves: Wave[] = []; private attack = 16; private eatPool = 0; private cutT = 0; private plough = 0; private support = 0; private goalB = -1; private patience = 0; grabbed: ('crane' | 'clock' | 'train')[] = []; private going: 'crane' | 'clock' | 'train' | null = null; private exploded = false;
  readonly start = v3(cellX(31), 0, cellX(31));

  constructor(slots: SlotDef[], seed = 11, people = PEOPLE) {
    this.city = new City(seed); this.rng = new Rng(seed * 7 + 1); this.monster = new Monster(this.rng); this.rubble = new Rubble(slots, this.rng);
    this.monster.p = { ...this.start }; this.monster.yaw = -2.3; this.monster.rest();
    for (let n = 0; n < people; n++) { const p = new Player(n, n === 0 ? '' : (NAMES[n - 1] as string), n === 0); this.people.push(p); this.bots.push(n === 0 ? null : new Bot(p, new Rng(seed + n * 17))); this.place(p, 62 + n * 3, n === 0 ? 0.78 : n * 2.4); }
    this.monster.animate(STEP, 0);
  }
  get me(): Player { return this.people[0] as Player; }
  tell(e: GameEvent): void { this.events.push(e); }

  /** Puts somebody on a roof about `far` metres from the monster. */
  private place(p: Player, far: number, a: number): void {
    let best: V3 | null = null, score = 1e9; const m = this.monster.p;
    for (const b of this.city.buildings) { if (b.alive < 9) continue; const c = b.chunks[b.chunks.length - 1] as number; if (!this.city.alive[c]) continue; const q = this.city.centre(c), y = q.y + FLOOR / 2, d = flat(q, m), ang = Math.abs(Math.atan2(Math.sin(Math.atan2(q.x - m.x, q.z - m.z) - a), Math.cos(Math.atan2(q.x - m.x, q.z - m.z) - a))); const s = Math.abs(d - far) + ang * 22 + Math.abs(y - 58) * 0.5 + this.people.reduce((k, o) => k + (o !== p && flat(o.p, q) < 5 ? 40 : 0), 0); if (s < score) { score = s; best = v3(q.x, y + 0.05, q.z); } }
    p.p = best ?? v3(m.x + Math.sin(a) * far, 90, m.z + Math.cos(a) * far); p.v = v3(); p.yaw = Math.atan2(m.x - p.p.x, m.z - p.p.z); p.state = 'free'; p.hook = null; p.hp = 3;
  }
  respawn(p: Player): void { this.place(p, clamp(this.monster.h * 1.7, 60, 120), this.rng.range(0, 6.28)); p.safe = 2.5; this.tell({ t: 'back', who: p.id }); }

  begin(): void { this.phase = 'intro'; this.clock = 0; this.monster.begin('born'); }
  skip(): void { if (this.phase === 'intro') while (this.phase === 'intro') this.step(idle()); }

  step(input: Input): void {
    const dt = STEP; this.now += dt; const m = this.monster;
    if (this.phase === 'title') { this.people.forEach((p, n) => { if (n) p.step(this, this.wander(n, dt), dt); }); return; }
    this.clock += dt;
    if (this.phase === 'intro') this.intro(dt); else if (this.phase === 'play') this.fight(dt); else if (this.phase === 'finale') this.finale();
    m.stepped.length = 0; m.animate(dt, this.now);
    for (const s of m.stepped) if (m.act !== 'born') { this.tell({ t: 'step', p: s.p, power: s.power }); this.trample(s.p, 0.075 * m.h + 1.5); for (const p of this.people) if (flat(p.p, s.p) < 0.075 * m.h + 0.8 && p.p.y < m.h * 0.07 + 1) p.hurt(this, sub(p.p, s.p), 17); }
    this.people.forEach((p, n) => p.step(this, n === 0 ? input : this.wander(n, dt), dt));
    this.shoot(); this.surge(dt); this.collapse(dt); this.rubble.step(this.now);
    if (this.phase === 'play' && this.clock > MATCH) { this.phase = 'finale'; this.won = false; this.clock = 0; m.begin('roar'); this.tell({ t: 'lost' }); this.tell({ t: 'roar', p: m.mouth(), long: true }); }
  }
  private wander(n: number, dt: number): Input { return (this.bots[n] as Bot).step(this, dt); }

  // ---- the beginning -------------------------------------------------------------------------------------------------------------------
  private intro(dt: number): void {
    const m = this.monster, t = this.clock, before = t - dt; const at = (x: number): boolean => before < x && t >= x;
    if (at(2.0)) { this.tell({ t: 'impact', p: { ...this.start } }); this.tell({ t: 'born' }); }
    if (t > 2.3 && t < 5.2) {
      const near = this.city.props.filter((p) => p.alive && p.kind !== 'rail' && flat(p.p, this.start) < 20 + (t - 2.3) * 26); for (let n = 0; n < 2 && near.length; n++) { const p = near[Math.floor(this.rng.next() * near.length)]; if (p && p.alive && this.rng.next() < 0.4) this.swallowProp(p.id); }
      if (this.rng.next() < 0.9) { const a = this.rng.range(0, 6.28), d = this.rng.range(3, 16); this.rubble.eat(this.rng.int(0, 3), v3(this.start.x + Math.sin(a) * d, 0.4, this.start.z + Math.cos(a) * d), this.rng.range(0.8, 2.2), this.rng.next(), this.now, m.h, null, MOUTH); }
    }
    if (at(5.4)) this.tell({ t: 'roar', p: m.mouth(), long: true });
    if (t >= INTRO) { this.phase = 'play'; this.clock = 0; m.begin('walk'); this.pick(); this.tell({ t: 'fight' }); }
  }

  // ---- the fight -----------------------------------------------------------------------------------------------------------------------
  private pick(): void {
    const m = this.monster; this.patience = 0; this.going = null;
    for (const l of this.city.landmarks) if (l.alive && this.clock > LAND[l.id].after) { this.going = l.id; m.target = v3(l.p.x, 0, l.id === 'train' ? this.trainZ() : l.p.z); this.goalB = -1; return; }
    let best: Building | null = null, s0 = 1e9; for (const b of this.city.buildings) { if (b.alive < 10) continue; const x = cellX(b.i + (b.w - 1) / 2), z = cellX(b.k + (b.d - 1) / 2), s = Math.hypot(x - m.p.x, z - m.p.z) + Math.hypot(x - this.me.p.x, z - this.me.p.z) * 0.45 + this.rng.range(0, 25) - (b.id === this.goalB ? 30 : 0); if (s < s0) { s0 = s; best = b; } }
    if (best) { this.goalB = best.id; m.target = v3(cellX(best.i + (best.w - 1) / 2), 0, cellX(best.k + (best.d - 1) / 2)); }
  }
  trainZ(): number { return this.phase === 'title' || this.phase === 'intro' ? 90 : 90 - 60 * smooth(0, 60, this.clock); }

  private fight(dt: number): void {
    const m = this.monster, near = this.closest(); m.aim = near ? { ...near.hand } : m.target; m.wounded = Math.max(m.wounded, 0);
    const goal = HEIGHT0 + (HEIGHT1 - HEIGHT0) * Math.min(1, m.mass / 1000) ** 0.72; const h0 = m.h; m.h = Math.min(HEIGHT1, damp(m.h, Math.max(m.h, goal), 0.5, dt)); this.attack -= dt;
    m.plates.forEach((p, n) => { if (h0 < p.from && m.h >= p.from) { p.alive = true; p.rip = 0; this.tell({ t: 'healed', plate: n }); } });
    m.open = m.act === 'open' ? 1 : 0; this.beam.on = false;
    if (m.act === 'walk') {
      this.patience += dt; const reach = this.going ? m.h * 0.3 + 7 : m.h * 0.2 + 13; const there = m.approach(dt, reach);
      if (this.attack <= 0 && near) { this.strike(near); return; }
      const by = this.going !== null && this.patience > 18 && flat(m.p, m.target) < m.h * 0.8 + 26; if (there || by || this.patience > 26) { if (this.going && (there || by)) { this.grab(this.going); this.going = null; } else if (there) { m.begin('eat'); this.eatPool = 0; } else this.pick(); }
    } else { m.speed = damp(m.speed, 0, 3, dt); }
    if (m.act === 'eat') this.feed(dt);
    else if (m.act === 'slam' && m.at > 1.13 && !m.hits) { m.hits = 1; const p = m.local(0, 0, 0.42); this.tell({ t: 'slam', p, power: m.h / HEIGHT1 }); this.waves.push({ p, r: 2, max: 26 + m.h * 0.95, hit: new Set() }); this.trample(p, 0.2 * m.h + 4); let k = 0; for (const c of this.city.near(v3(p.x, m.h * 0.1, p.z), m.h * 0.17 + 5)) if (k++ < 14) this.knock(c, p, 14); }
    else if (m.act === 'beam') this.burn(dt);
    else if (m.act === 'throw' && m.at > 1.1 && !m.hits) { m.hits = 1; if (near) this.lob(near); }
    const long: Partial<Record<string, number>> = { slam: 2.6, beam: 4.5, throw: 2.2, roar: 2.7, stagger: 2.3, open: OPEN_FOR }; const l = long[m.act];
    if (l !== undefined && m.at > l) { if (m.act === 'open') { m.plates.forEach((p, n) => { if (n % 2 === 0) { p.alive = true; p.rip = 0; this.tell({ t: 'healed', plate: n }); } }); m.heart = 0; this.tell({ t: 'roar', p: m.mouth(), long: false }); } m.begin('walk'); this.pick(); this.attack = Math.max(this.attack, 3); }
    this.plough -= dt; if (this.plough <= 0) { this.plough = 0.12; this.wade(); }
  }
  private closest(): Player | null { let b: Player | null = null, d = 1e9; for (const p of this.people) { if (p.state === 'down' || p.state === 'cling') continue; const x = dist(p.p, this.monster.p) * (p.human ? 0.55 : 1); if (x < d) { d = x; b = p; } } return b; }

  private strike(p: Player): void {
    const m = this.monster, d = flat(p.p, m.p); const rage = clamp(this.clock / MATCH, 0, 1); this.attack = this.rng.range(7, 11) - rage * 3.5;
    if (d > 190) { this.attack = 4; return; } const x = this.rng.next();
    if (d < m.h * 0.8 + 14 && p.p.y < m.h * 0.6 && x < 0.7) { m.begin('slam'); return; }
    if (x < 0.55 && m.h > 20) { m.begin('beam'); m.beamTo = add(p.p, v3(this.rng.range(-26, 26), -14, this.rng.range(-26, 26))); this.tell({ t: 'charge' }); this.cutT = 0; return; }
    m.begin('throw');
  }

  private feed(dt: number): void {
    const m = this.monster, b = this.city.buildings[this.goalB]; if (!b) { m.begin('walk'); this.pick(); return; }
    const s = m.s; if (m.at < dt * 2 || this.patience > 1.4) {
      this.patience = 0; const f = v3(m.p.x, m.h * this.rng.range(0.38, 0.75), m.p.z); let best = -1, d0 = 1e9; for (const c of b.chunks) { if (!this.city.alive[c]) continue; const q = this.city.centre(c), d = dist(q, f); if (d < d0) { d0 = d; best = c; } }
      if (best < 0 || d0 > m.h * 0.62 + 24) { m.begin('walk'); this.pick(); if (this.rng.next() < 0.25) { m.begin('roar'); this.tell({ t: 'roar', p: m.mouth(), long: false }); } return; } m.eatAt = this.city.centre(best);
    }
    this.patience += dt; const to = Math.atan2(m.eatAt.x - m.p.x, m.eatAt.z - m.p.z), off = Math.atan2(Math.sin(to - m.yaw), Math.cos(to - m.yaw)); m.yaw += clamp(off, -1, 1) * dt * 1.2;
    this.eatPool += dt * (4 + m.h * 0.13); const r = 7 + m.h * 0.2;
    while (this.eatPool > 1) { this.eatPool--; const l = this.city.near(m.eatAt, r).filter((c) => this.city.open(c)); if (!l.length) { this.patience = 9; break; } const c = l[Math.floor(this.rng.next() * l.length)] as number; this.devour(c, s); }
    if (m.at > 7.5 || (this.attack < -2 && m.at > 3)) { m.begin('walk'); this.pick(); }
  }
  /** Tears a chunk out and sends its pieces to the body. */
  private devour(c: number, s: number): void {
    const p = this.city.centre(c), m = this.monster; if (!this.take(c)) return; this.tell({ t: 'tear', p, big: 1 }); const n = clamp(Math.round(5.5 / (s * 0.85)), 1, 3);
    for (let q = 0; q < n; q++) this.rubble.eat(this.rng.next() < 0.12 ? 5 : this.rng.int(0, 3), add(p, v3(this.rng.range(-3, 3), this.rng.range(-2, 2), this.rng.range(-3, 3))), n > 1 ? 4.2 : 6, this.tintOf(c), this.now, m.h, null, MOUTH); m.mass++; this.eaten++;
  }
  private take(c: number): boolean { if (!this.city.remove(c)) return false; this.changed.push(c); return true; }
  private tintOf(c: number): number { return this.city.style(c) / 8 + 0.06 * this.rng.next(); }
  private knock(c: number, from: V3, power: number): void { const p = this.city.centre(c); if (!this.take(c)) return; const d = norm(sub(p, from)); this.tell({ t: 'crash', p, big: 1 }); this.rubble.drop(this.rng.int(0, 3), p, 5.6, this.tintOf(c), this.now, v3(d.x * power * this.rng.range(0.6, 1.3), this.rng.range(3, 11), d.z * power * this.rng.range(0.6, 1.3))); }

  /** Whatever the body walks into breaks. */
  private wade(): void {
    const m = this.monster; let n = 0; const seen = new Set<number>(); for (const p of this.people) if (p.state === 'cling') for (const c of this.city.near(v3(p.p.x, p.p.y + 1, p.p.z), 7.5)) if (n++ < 3) this.knock(c, m.p, 10); n = 0;
    for (const b of HULL) { if (n > 5) break; const a = m.pose.headOf(b.bone), e = m.pose.tailOf(b.bone), mid = mul(add(a, e), 0.5), r = b.r * m.s; for (const c of this.city.near(mid, r + dist(a, e) / 2 + 4)) { if (seen.has(c) || n > 5) continue; const q = this.city.centre(c); if (segment(q, a, e).d > r + 2.6) continue; seen.add(c); n++; if (this.rng.next() < 0.5) this.devour(c, m.s); else this.knock(c, m.p, 9 + m.speed); } }
  }
  private trample(p: V3, r: number): void { for (const q of this.city.props) if (q.alive && flat(q.p, p) < r) { if (q.kind === 'car' && this.rng.next() < 0.75) this.swallowProp(q.id); else this.breakProp(q.id, p); } }
  private swallowProp(id: number): void { const q = this.city.props[id]; if (!q?.alive) return; q.alive = false; this.props.gone.push(id); this.rubble.eat(q.kind === 'car' ? 4 : 5, add(q.p, v3(0, 1, 0)), q.kind === 'car' ? 4.4 : 5, q.tint, this.now, this.monster.h, null, MOUTH); this.monster.mass += 0.3; }
  private breakProp(id: number, from: V3): void { const q = this.city.props[id]; if (!q?.alive) return; q.alive = false; this.props.gone.push(id); const d = norm(sub(q.p, from)); this.rubble.drop(q.kind === 'car' ? 4 : 5, add(q.p, v3(0, 1, 0)), q.kind === 'car' ? 4.4 : q.kind === 'rail' ? 9 : 5, q.tint, this.now, v3(d.x * 14, 15, d.z * 14)); this.tell({ t: 'crash', p: q.p, big: 0.5 }); }

  private grab(what: 'crane' | 'clock' | 'train'): void {
    const m = this.monster, l = this.city.landmarks.find((x) => x.id === what); if (!l?.alive) return; l.alive = false; this.grabbed.push(what); m.mass += 90; this.tell({ t: 'grab', what }); m.begin('roar'); this.tell({ t: 'roar', p: m.mouth(), long: true });
    if (what === 'train') for (const p of this.city.props) if (p.alive && p.kind === 'rail' && Math.abs(p.p.z - m.p.z) < 60) this.breakProp(p.id, m.p);
    const dead = m.plates.findIndex((p) => !p.alive && p.from <= m.h); if (dead >= 0) { const p = m.plates[dead]; if (p) { p.alive = true; p.rip = 0; this.tell({ t: 'healed', plate: dead }); } }
  }

  private burn(dt: number): void {
    const m = this.monster; if (m.at < 1.35 || m.at > 4.0) return; if (!m.hits) { m.hits = 1; this.tell({ t: 'beam', on: true }); }
    const goal = add(m.aim, v3(0, -0.5, 0)); const d0 = sub(goal, m.beamTo), l0 = len(d0), v = Math.min(l0, dt * (15 + 9 * this.clock / MATCH)); if (l0 > 0.1) m.beamTo = add(m.beamTo, mul(d0, v / l0));
    const a = m.mouth(), dir = norm(sub(m.beamTo, a)); const hit = this.city.ray(a, dir, 260); let b = hit ? hit.p : add(a, mul(dir, 260)); if (!hit && dir.y < 0) { const t = a.y / -dir.y; if (t < 260) b = add(a, mul(dir, t)); }
    this.beam = { on: true, a, b }; this.cutT -= dt;
    if (this.cutT <= 0) { this.cutT = 0.07; this.tell({ t: 'cut', p: b }); if (hit) { let n = 0; for (const c of this.city.near(add(b, mul(dir, 3)), 7.5)) if (n++ < 2) this.knock(c, sub(b, mul(dir, 9)), 9); } else if (b.y < 1) this.trample(b, 5); }
    for (const p of this.people) if (segment(v3(p.p.x, p.p.y + 1, p.p.z), a, b).d < 2.3 + m.s * 0.12) p.hurt(this, sub(p.p, b), 19);
    if (m.at + dt >= 4.0) this.tell({ t: 'beam', on: false });
  }

  private lob(p: Player): void {
    const m = this.monster, from = m.pose.tailOf(BONE.handR as number), d = dist(from, p.p), t = clamp(d / 52, 0.7, 2.6), at = add(p.p, mul(p.v, t * 0.7)); at.y = Math.max(1, at.y); const v = v3((at.x - from.x) / t, (at.y - from.y) / t + 0.5 * GRAVITY * t, (at.z - from.z) / t);
    const n = this.rubble.drop(this.rng.int(0, 3), from, clamp(m.h * 0.13, 3.5, 9), this.rng.next() * 0.5, this.now, v, 12); this.shots.push({ n, at, when: this.now + t, from: -1 }); this.tell({ t: 'throw', p: from });
  }
  hurl(p: Player): void {
    p.carry = false; const m = this.monster, from = add(p.hand, v3(0, 1, 0)), head = m.pose.headOf(BONE.head as number), d = dist(from, head); this.tell({ t: 'hurl', who: p.id }); if (d > 170) return;
    const t = clamp(d / 75, 0.35, 2), v = v3((head.x - from.x) / t, (head.y - from.y) / t + 0.5 * GRAVITY * t, (head.z - from.z) / t); const n = this.rubble.drop(0, from, 2.6, 0.9, this.now, v, 8); this.shots.push({ n, at: head, when: this.now + t, from: p.id }); p.score += 150;
  }
  private shoot(): void {
    this.shots = this.shots.filter((s) => {
      const w = s.n >= 0 ? this.rubble.where(s.n, this.now, this.monster.pose).p : s.at; if (s.from < 0) for (const p of this.people) if (dist(p.p, w) < 4.6) p.hurt(this, sub(p.p, w), 20);
      if (this.now < s.when) return true;
      if (s.from >= 0) { this.tell({ t: 'struck', p: s.at }); const a = this.monster.act; if (this.phase === 'play' && (a === 'walk' || a === 'eat' || a === 'throw' || a === 'slam' || a === 'beam')) { if (a === 'beam') this.tell({ t: 'beam', on: false }); this.monster.begin('stagger'); this.monster.wounded = 1; this.tell({ t: 'stagger', p: s.at }); } }
      else { this.tell({ t: 'crash', p: s.at, big: 2 }); let n = 0; for (const c of this.city.near(s.at, 10)) if (n++ < 6) this.knock(c, s.at, 12); }
      return false;
    });
  }
  private surge(dt: number): void { this.waves = this.waves.filter((w) => { w.r += dt * 62; for (const p of this.people) if (!w.hit.has(p.id) && p.p.y < 5.5 && Math.abs(flat(p.p, w.p) - w.r) < 3.2) { w.hit.add(p.id); p.hurt(this, sub(p.p, w.p), 19); } return w.r < w.max; }); }

  // ---- people against the monster ------------------------------------------------------------------------------------------------------
  findAnchor(p: Player, yaw: number, pitch: number): Anchor | null {
    const m = this.monster, o = p.hand, cam = v3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    if (this.phase === 'play') {
      const test = (q: V3, cone: number): number => { const d = sub(q, o), l = len(d); if (l > REACH + m.h * 0.35 || l < 3) return -1; const c = dot(d, cam) / l; return c > cone && this.city.clear(o, q, 3) ? c * 2 - l / 300 : -1; };
      if (m.act === 'open') { const q = m.heartAt(); if (test(q, 0.86) > 0) return { kind: 'heart', p: q, chunk: -1, index: 0, local: HEART.at }; }
      let best = -1, s0 = 0; m.plates.forEach((x, n) => { if (!x.alive) return; const q = m.plateAt(n), s = test(q, 0.955); if (s > s0 && dot(m.pose.dir(x.bone, x.n), sub(o, q)) > -4) { s0 = s; best = n; } }); if (best >= 0) return { kind: 'plate', p: m.plateAt(best), chunk: -1, index: best, local: v3() };
    }
    let pick: Anchor | null = null, score = -1e9; const up0 = clamp(pitch, -0.2, 0.9);
    for (const up of [0.18, 0.4, 0.62, 0.85]) for (const side of [0, -0.22, 0.22, -0.48, 0.48, -0.8, 0.8]) {
      const e = clamp(up + up0 * 0.45, 0.1, 1.25), a = yaw + side, d = v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); const h = this.city.ray(o, d, REACH); if (!h || h.dist < 8 || h.p.y < o.y + 5) continue;
      const s = -Math.abs(h.dist - 42) * 0.03 - Math.abs(side) * 1.5 - Math.abs(e - 0.65) * 0.8; if (s > score) { score = s; pick = { kind: 'wall', p: h.p, chunk: h.chunk, index: 0, local: v3() }; }
    }
    if (pick) return pick;
    // nothing to hold on to: the monster itself will do, or the nearest roof edge
    for (const b of HULL) { const q = m.pose.headOf(b.bone), d = sub(q, o), l = len(d); if (l < REACH && q.y > o.y + 6 && dot(d, cam) / l > 0.6 && this.phase === 'play' && this.city.clear(o, q, 6)) return { kind: 'body', p: q, chunk: -1, index: b.bone, local: v3((HULL_HEAD[b.bone] as V3).x, (HULL_HEAD[b.bone] as V3).y, (HULL_HEAD[b.bone] as V3).z) }; }
    for (const side of [0, 0.3, -0.3, 0.7, -0.7, 1.1, -1.1]) { const a = yaw + side; for (const e of [0.02, -0.15]) { const h = this.city.ray(o, v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), REACH); if (h && h.dist > 6) return { kind: 'wall', p: v3(h.p.x, Math.max(h.p.y, o.y) + 7, h.p.z), chunk: h.chunk, index: 0, local: v3() }; } }
    return null;
  }
  ripPlate(p: Player, n: number, dt: number): void {
    const m = this.monster, x = m.plates[n]; if (!x?.alive || this.phase !== 'play') return; x.rip += dt * (p.human ? 0.72 : 0.02); p.score += dt * 40; if (x.rip < 1) return;
    x.alive = false; p.ripped++; p.score += 1000; const at = m.plateAt(n), nn = m.pose.dir(x.bone, x.n); for (const r of this.rubble.riders((s) => s[0] === x.bone && dist(v3(s[1], s[2], s[3]), x.at) < x.r * 1.35)) this.rubble.release(r, m.pose, m.h, add(mul(nn, this.rng.range(8, 24)), v3(this.rng.range(-7, 7), this.rng.range(6, 20), this.rng.range(-7, 7))), this.now);
    const left = m.plates.filter((q) => q.alive || q.from > m.h).length; this.tell({ t: 'ripped', who: p.id, plate: n, p: at, left }); m.wounded = 1.4; p.off(this, nn); p.carry = true;
    if (left === 0) { m.begin('open'); m.heart = 0; this.tell({ t: 'open' }); } else if (m.act !== 'stagger') { if (m.act === 'beam') this.tell({ t: 'beam', on: false }); m.begin('stagger'); this.tell({ t: 'stagger', p: at }); }
  }
  tearHeart(p: Player, dt: number): void {
    const m = this.monster; if (m.act !== 'open' || this.phase !== 'play') return; m.heart += dt * (p.human ? 0.42 : 0.012); p.score += dt * 120; if (m.heart < 1) return;
    this.phase = 'finale'; this.clock = 0; this.won = true; this.winner = p.id; p.score += 5000; p.cheer = true; m.begin('dead'); this.exploded = false; p.off(this, ahead(m.yaw)); p.v.y = 26; this.tell({ t: 'won', who: p.id });
  }

  private finale(): void {
    const m = this.monster; this.slow = this.won ? (this.clock < 1.1 ? 0.28 : this.clock < 3.2 ? 0.55 : 1) : 1;
    if (this.won && this.clock > 2.5) {
      if (!this.exploded) { this.exploded = true; this.tell({ t: 'boom', p: m.heartAt() }); this.waves = []; }
      const c = m.heartAt(); const l = this.rubble.riders(() => true), n = Math.min(l.length, 26); for (let q = 0; q < n; q++) { const k = l[Math.floor(this.rng.next() * l.length)] as number; if ((this.rubble.pieces[k] as { slot: number }).slot < 0) continue; const w = this.rubble.where(k, this.now, m.pose).p, d = norm(sub(w, c)); this.rubble.release(k, m.pose, m.h, add(mul(d, this.rng.range(8, 34)), v3(0, this.rng.range(2, 22), 0)), this.now, 60); }
    }
    if (this.clock > (this.won ? 9 : 6)) this.phase = 'result';
  }

  // ---- buildings coming down -----------------------------------------------------------------------------------------------------------
  private collapse(dt: number): void {
    this.support -= dt; if (this.support <= 0) { this.support = 0.2; for (const b of this.city.buildings) if (b.dirty) { const l = this.city.unsupported(b); if (l.length) this.tip(b, l); } }
    for (let g = 0; g < this.falls.length; g++) {
      const f = this.falls[g] as Fall; if (!f.live) continue; f.age += dt; f.turn += (1.25 * GRAVITY / Math.max(18, f.height)) * Math.sin(f.angle + 0.03) * dt; f.angle += f.turn * dt; f.sink += (f.age < 0.6 ? 1.5 : 5) * dt * (f.angle < 0.25 ? 1 : 0.2);
      f.q = qaxis(f.axis, f.angle); const r = qrot(f.q, f.pivot); f.t = v3(f.pivot.x - r.x, f.pivot.y - r.y - f.sink, f.pivot.z - r.z); if (Math.round(f.age * 60) % 3) continue;
      const keep: number[] = []; let broke = 0; for (const c of f.chunks) {
        const p = add(qrot(f.q, this.city.centre(c)), f.t); const other = this.city.chunkAtPoint(p); const down = p.y < 2.5 || f.angle > 1.75;
        if ((down || other >= 0) && broke < 14) { broke++; const arm = sub(p, f.pivot), v = cross(mul(f.axis, f.turn), arm); this.changed.push(c); this.fallen.delete(c); this.rubble.drop(this.rng.int(0, 3), v3(p.x, Math.max(1, p.y), p.z), 6, this.tintOf(c), this.now, v3(v.x * 0.5 + this.rng.range(-5, 5), Math.max(-14, v.y * 0.4) + this.rng.range(0, 7), v.z * 0.5 + this.rng.range(-5, 5))); this.tell({ t: 'landed', p, big: 1 }); if (other >= 0 && this.rng.next() < 0.6) this.knock(other, sub(p, v3(v.x, 0, v.z)), 8); for (const q of this.people) if (dist(q.p, p) < 6) q.hurt(this, sub(q.p, p), 16); } else keep.push(c);
      }
      f.chunks = keep; if (!keep.length || f.age > 16) { for (const c of keep) { this.changed.push(c); this.fallen.delete(c); } f.chunks = []; f.live = false; }
    }
  }
  /** chunk → index of the falling group that carries it. */
  readonly fallen = new Map<number, number>();
  private tip(b: Building, l: number[]): void {
    const g = this.falls.findIndex((f) => !f.live); let low = 99; for (const c of l) low = Math.min(low, this.city.cl[c] as number); const mid = v3(); for (const c of l) { const q = this.city.centre(c); mid.x += q.x / l.length; mid.y += q.y / l.length; mid.z += q.z / l.length; }
    if (l.length < 8 || g < 0) { for (const c of l) { const p = this.city.centre(c); if (!this.take(c)) continue; b.dirty = false; if (this.rng.next() < 0.55) this.rubble.drop(this.rng.int(0, 3), p, 5.6, this.tintOf(c), this.now, v3(this.rng.range(-4, 4), this.rng.range(-3, 2), this.rng.range(-4, 4))); this.tell({ t: 'landed', p, big: 0.6 }); } return; }
    // it tips towards the side on which nothing carries it: away from what still stands below, or towards the monster
    const under = v3(); let n = 0; for (const c of b.chunks) if (this.city.alive[c] && this.city.cl[c] === low - 1) { const q = this.city.centre(c); under.x += q.x; under.z += q.z; n++; }
    let d = n ? v3(mid.x - under.x / n, 0, mid.z - under.z / n) : v3(this.monster.p.x - mid.x, 0, this.monster.p.z - mid.z); if (len(d) < 0.6) d = v3(this.monster.p.x - mid.x + this.rng.range(-9, 9), 0, this.monster.p.z - mid.z + this.rng.range(-9, 9)); d = norm(d);
    const f = this.falls[g] as Fall; f.live = true; f.chunks = l; f.age = 0; f.angle = 0.012; f.turn = 0.045; f.sink = 0; f.axis = norm(v3(d.z, 0, -d.x)); f.pivot = v3(mid.x + d.x * 7, low * FLOOR, mid.z + d.z * 7); f.height = (mid.y - f.pivot.y) * 2; f.q = q4(); f.t = v3();
    for (const c of l) { this.city.remove(c); this.fallen.set(c, g); this.changed.push(c); } b.dirty = false; this.tell({ t: 'topple', p: mid, count: l.length });
  }
}
const HULL_HEAD: Record<number, V3> = {}; { const m = new Monster(new Rng(1)); for (const b of HULL) { const q = m.pose.headOf(b.bone), t = m.pose.t[b.bone] as V3, r = m.pose.r[b.bone] as Q4; const inv = qrot(q4(-r.x, -r.y, -r.z, r.w), sub(q, t)); HULL_HEAD[b.bone] = mul(inv, 1 / m.pose.s); } }

