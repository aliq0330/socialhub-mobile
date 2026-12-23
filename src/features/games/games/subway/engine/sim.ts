import type { Layout, Obstacle } from './layout.ts';
import { BODY, COURSES, HALF, LEVELS, type CourseRules, type LevelRules } from './rules.ts';

/*
 * The simulation of "Rüzgâr Kuryeleri": a courier on a flying board, one course from start to finish. Fixed steps of 1/120 s, driven by buttons only.
 *
 * It knows nothing of the 3D road: a run is where the rider is along the course (`s`), across it (`x`) and above it (`h`), so the whole game is a few
 * numbers. Only + - * / and comparisons are used, no sin, exp or sqrt: every phone and the server get exactly the same bits.
 */
export const dt = 1 / 120;

/** The buttons held during one step. `jump`, `flip` and `turbo` act when they go down. */
export interface Control {
  steer?: number;
  jump?: boolean;
  flip?: boolean;
  turbo?: boolean;
}
export const NONE: Control = Object.freeze({});

export type RunMode = 'road' | 'rail' | 'down' | 'done' | 'over';
export type FallReason = 'edge' | 'gap' | 'wall' | 'pillar' | 'hurdle' | 'blade';
export type EventType = 'jump' | 'land' | 'near' | 'catch' | 'release' | 'flip' | 'spark' | 'pad' | 'turbo' | 'fall' | 'back' | 'finish' | 'over';
export interface RunEvent {
  type: EventType;
  /** Seconds into the run, metres along the course, metres across it, metres above it. */
  t: number;
  s: number;
  x: number;
  h: number;
  /** Rail: the lean when it happened (radians). */
  angle: number;
}

/** Seconds a fall takes until the rider is back on the road, and how long nothing can touch them then. */
export const DOWN_TIME = 1;
export const SAFE_TIME = 1.9;
/** Metres the rider is put back before the place of the fall. */
export const PUT_BACK = 24;
/** Half a turn, the lean of a held steering button on the rail, and how fast one swings (radians, radians a second). */
export const HALF_TURN = 3.14159265;
export const LEAN = 1.2;
const SWING = 8.6;
const GRAVITY = 31;
/** Up speed of a jump; the higher one after a rail. */
const JUMP = 12.4;
const HOP = 7;
/** Height of a hurdle and of walls and pillars. */
export const HURDLE = 1.35;
/** Turbo: what a spark gives, what a push of the button costs, how long it lasts and how much faster it is. */
export const SPARK_ENERGY = 5;
export const TURBO_COST = 40;
const TURBO_TIME = 2.3;
const TURBO_PUSH = 0.34;
const PAD_TIME = 1.1;

/** Shares of the way to a goal covered in one step (1 - e^(-rate / 120), written out so that no machine has to work them out). */
const TO_STEER = 0.0951626;
const TO_SPEED = 0.0165285;
const TO_SIDE = 0.0951626;

/** A soft swing -1..1 with a period of 1, made of parabolas (a sine would differ in its last digit between machines). */
export function swing(t: number): number {
  const k = t - Math.floor(t);
  return k < 0.5 ? 16 * k * (0.5 - k) : -16 * (k - 0.5) * (1 - k);
}
/** Where the opening of a wall begins at time `t`. */
export const wallEdge = (o: Extract<Obstacle, { kind: 'wall' }>, t: number): number => o.edge + o.sway * swing(t * 0.55 + o.phase);
/** Where a pillar stands at time `t`. */
export const pillarAt = (o: Extract<Obstacle, { kind: 'pillar' }>, t: number): number => o.x + o.sway * swing(t * 0.42 + o.phase);
/** The angle a blade hangs at (0 = over the rail, left is negative), swinging a little on the moving levels. */
export const bladeAt = (o: Extract<Obstacle, { kind: 'blade' }>, t: number, moving: boolean): number => o.at * 1.25 + (moving ? 0.16 * swing(t * 0.7 + o.phase) : 0);

/** The nearest way round from one angle to another. */
export function turnBetween(a: number, b: number): number {
  let d = a - b;
  while (d > HALF_TURN) d -= 2 * HALF_TURN;
  while (d < -HALF_TURN) d += 2 * HALF_TURN;
  return d;
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

export class Run {
  readonly layout: Layout;
  readonly course: CourseRules;
  readonly level: LevelRules;
  tick = 0;
  time = 0;
  mode: RunMode = 'road';
  s = 0;
  /** Across the road and its speed; above the road and its speed. */
  x = 0;
  dx = 0;
  h = 0;
  dh = 0;
  speed: number;
  /** The steering as the body follows it, -1..1. */
  steer = 0;
  /** Rail: which side of it the board hangs (0 above, 1 below) and the angle around it. */
  flip = 0;
  angle = 0;
  /** 0..100; a push of turbo costs TURBO_COST. */
  energy = 0;
  sparks = 0;
  /** Seconds left of a push (turbo or plate) and of being untouchable after a fall. */
  push = 0;
  safe = 0;
  falls = 0;
  /** Falls a solo run may take; a race goes on for ever. */
  readonly lives: number;
  reason: FallReason | undefined = undefined;
  fellAt = 0;
  finish: number | undefined = undefined;
  /** Set when the last life is gone. */
  over: number | undefined = undefined;
  events: RunEvent[] = [];
  private prev: Control = NONE;
  /** The first obstacle, spark, plate and rail that is not behind the rider yet. */
  private atObstacle = 0;
  private atSpark = 0;
  private atPad = 0;
  private atRail = 0;
  private readonly base: number;
  /** Sparks already taken (they stay taken after a fall). */
  readonly taken: Uint8Array;

  constructor(layout: Layout, options: { lives?: number; speed?: number } = {}) {
    this.layout = layout;
    this.course = COURSES[layout.setup.course];
    this.level = LEVELS[layout.setup.level];
    this.lives = options.lives ?? this.level.lives;
    this.base = this.level.speed * this.course.pace * (options.speed ?? 1);
    this.speed = this.base * 0.55;
    this.taken = new Uint8Array(layout.sparks.length);
  }

  /** Speed without a push. */
  get cruise(): number {
    return this.base;
  }

  private event(type: EventType): void {
    this.events.push({ type, t: this.time, s: this.s, x: this.x, h: this.h, angle: this.angle });
  }

  private fall(reason: FallReason): void {
    if (this.safe > 0) return;
    this.reason = reason;
    this.falls += 1;
    this.fellAt = this.time;
    this.push = 0;
    this.event('fall');
    if (this.falls > this.lives) {
      this.mode = 'over';
      this.over = this.time;
      this.event('over');
    } else this.mode = 'down';
  }

  /** Back on the road a little before the place of the fall, on solid ground, untouchable for a moment. */
  private back(): void {
    const { obstacles, rails } = this.layout;
    let to = Math.max(0, this.s - PUT_BACK);
    // Not into a hole; a fall from the rail begins again on the rail.
    for (const o of obstacles) if (o.kind === 'gap' && to > o.s - 14 && to < o.end + 1) to = o.s - 14;
    this.s = Math.max(0, to);
    this.atObstacle = this.atRail = 0;
    while (this.atObstacle < obstacles.length && endOf(obstacles[this.atObstacle]!) < this.s) this.atObstacle += 1;
    while (this.atRail < rails.length && rails[this.atRail]![1] <= this.s) this.atRail += 1;
    const rail = rails[this.atRail];
    this.mode = rail && this.s >= rail[0] ? 'rail' : 'road';
    this.x = this.dx = this.h = this.dh = this.steer = this.angle = this.flip = 0;
    this.speed = this.base * 0.62;
    this.safe = SAFE_TIME;
    this.event('back');
  }

  /** One step of 1/120 s with the buttons held now. */
  step(control: Control = NONE): void {
    this.tick += 1;
    this.time = this.tick / 120;
    const jump = !!control.jump && !this.prev.jump;
    const flip = !!control.flip && !this.prev.flip;
    const turbo = !!control.turbo && !this.prev.turbo;
    const want = control.steer ? (control.steer > 0 ? 1 : -1) : 0;
    this.prev = control;
    if (this.mode === 'over') return;
    if (this.mode === 'down') {
      if (this.time - this.fellAt >= DOWN_TIME) this.back();
      return;
    }
    this.steer += (want - this.steer) * TO_STEER;
    if (this.mode === 'done') {
      this.speed += (this.base * 0.35 - this.speed) * TO_SPEED;
      this.s += this.speed * dt;
      this.x -= this.x * TO_SPEED;
      this.land();
      return;
    }
    if (this.safe > 0) this.safe = Math.max(0, this.safe - dt);
    if (turbo && this.energy >= TURBO_COST) {
      this.energy -= TURBO_COST;
      this.push = Math.max(this.push, TURBO_TIME);
      this.event('turbo');
    }
    if (this.push > 0) this.push = Math.max(0, this.push - dt);
    this.speed += (this.base * (this.push > 0 ? 1 + TURBO_PUSH : 1) - this.speed) * TO_SPEED;
    const old = this.s;
    this.s = old + this.speed * dt;

    const rail = this.layout.rails[this.atRail];
    if (this.mode === 'road') {
      if (rail && this.s >= rail[0]) {
        // The rail pulls the board in from wherever it is: nobody can miss it.
        this.mode = 'rail';
        this.angle = clamp(this.x * 0.16, -0.8, 0.8);
        this.flip = 0;
        this.x = this.dx = 0;
        this.event('catch');
      }
    } else if (rail && this.s >= rail[1]) {
      this.mode = 'road';
      this.atRail += 1;
      this.x = 0;
      this.dx = this.steer * 3;
      this.angle = this.flip = 0;
      this.dh = HOP;
      this.h = 0.05;
      this.event('release');
    }

    if (this.mode === 'road') this.road(want, jump);
    else {
      if (flip || jump) {
        this.flip = 1 - this.flip;
        this.event('flip');
      }
      const goal = this.flip * HALF_TURN + want * LEAN * (this.flip ? -1 : 1);
      this.angle += clamp(goal - this.angle, -SWING * dt, SWING * dt);
      this.h = 0;
    }
    if ((this.mode as RunMode) === 'down' || (this.mode as RunMode) === 'over') return;
    this.touch(old);
    if ((this.mode as RunMode) === 'down' || (this.mode as RunMode) === 'over') return;
    this.collect(old);
    if (this.s >= this.course.length) {
      this.finish = this.time;
      this.mode = 'done';
      this.push = 0;
      this.event('finish');
    }
  }

  private land(): void {
    if (this.h <= 0 && this.dh <= 0) return;
    this.h += dt * (this.dh - GRAVITY * dt * 0.5);
    this.dh -= GRAVITY * dt;
    if (this.h <= 0) {
      this.h = 0;
      this.dh = 0;
      this.event('land');
    }
  }

  private road(want: number, jump: boolean): void {
    // Faster boards steer faster, so a step to the side takes the same length of road on every level.
    const grip = 6.6 + this.base * 0.115;
    this.dx += (want * grip - this.x * 0.7 - this.dx) * TO_SIDE;
    this.x += this.dx * dt;
    if (this.level.guarded || this.safe > 0) {
      const most = HALF - BODY;
      if (this.x > most) { this.x = most; if (this.dx > 0) this.dx = 0; }
      if (this.x < -most) { this.x = -most; if (this.dx < 0) this.dx = 0; }
    } else if (this.h <= 0 && (this.x > HALF + 0.15 || this.x < -HALF - 0.15)) return this.fall('edge');
    if (jump && this.h === 0) {
      this.dh = JUMP;
      this.h = 0.001;
      this.event('jump');
    } else this.land();
  }

  /** Walls, pillars, hurdles, holes and blades between the last step and this one. */
  private touch(old: number): void {
    const { obstacles } = this.layout;
    while (this.atObstacle < obstacles.length) {
      const o = obstacles[this.atObstacle]!;
      const end = endOf(o);
      if (end < old - 1.4) { this.atObstacle += 1; continue; }
      if (o.s > this.s + 1.4) return;
      if (o.kind === 'gap') {
        if (this.h <= 0 && this.s > o.s && this.s < o.end) return this.fall('gap');
        if (this.s < o.end) return;
      } else {
        const close = this.s > o.s - 1.1 && this.s < o.s + 1.1;
        if (close) {
          if (o.kind === 'wall' && (this.x - wallEdge(o, this.time)) * o.side < BODY * 0.8) return this.fall('wall');
          if (o.kind === 'pillar' && Math.abs(this.x - pillarAt(o, this.time)) < o.half + BODY * 0.8) return this.fall('pillar');
          if (o.kind === 'hurdle' && this.h < HURDLE) return this.fall('hurdle');
          if (o.kind === 'blade' && Math.abs(turnBetween(this.angle, bladeAt(o, this.time, this.level.moving))) < this.level.blade) return this.fall('blade');
        }
        if (this.s <= o.s + 1.4) return;
      }
      this.event('near');
      this.atObstacle += 1;
    }
  }

  private collect(old: number): void {
    const { sparks, pads } = this.layout;
    while (this.atSpark < sparks.length && sparks[this.atSpark]!.s < old - 1.4) this.atSpark += 1;
    for (let i = this.atSpark; i < sparks.length && sparks[i]!.s <= this.s + 1.4; i += 1) {
      if (this.taken[i]) continue;
      const p = sparks[i]!;
      const near = this.mode === 'rail'
        ? Math.abs(turnBetween(this.angle, p.x * LEAN)) < 0.75
        : Math.abs(p.x - this.x) < 1.7 && Math.abs(p.h - this.h) < 2;
      if (!near) continue;
      this.taken[i] = 1;
      this.sparks += 1;
      this.energy = Math.min(100, this.energy + SPARK_ENERGY);
      this.event('spark');
    }
    while (this.atPad < pads.length && pads[this.atPad]!.s <= this.s) {
      const p = pads[this.atPad]!;
      this.atPad += 1;
      if (p.s > old && this.mode === 'road' && this.h < 0.6 && Math.abs(p.x - this.x) < 1.75) {
        this.push = Math.max(this.push, PAD_TIME);
        this.event('pad');
      }
    }
  }
}

const endOf = (o: Obstacle): number => (o.kind === 'gap' ? o.end : o.s);
