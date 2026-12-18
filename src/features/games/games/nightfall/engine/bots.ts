import type { Box, MapDef, SiteId, Team } from './map.ts';
import { siteAt } from './map.ts';
import type { Rng } from './math.ts';
import { angleDiff, clamp, createRng } from './math.ts';
import type { Nav, NavNode } from './nav.ts';
import { nearestNode, nodesIn, path } from './nav.ts';
import { BTN, DT } from './movement.ts';
import type { BotLevel, RoundPhase } from './protocol.ts';
import { SLOT } from './protocol.ts';
import type { BuyItem, WeaponId } from './weapons.ts';
import { WEAPONS, recoilOffset } from './weapons.ts';

/**
 * Computer players for NIGHTFALL: the brain of one bot. The room (room.ts) builds a `BotSense` for each bot every tick (only what a
 * player could know: its own state, the positions of living enemies together with a line-of-sight test, sounds, its team and the
 * bomb) and the brain answers with one input command and a shopping list, exactly what a phone sends. The room applies them through
 * the same code as a real player's input, so a bot cannot move faster, shoot faster or see more than a person (no wallhack: an enemy
 * counts only after the brain's own cone-of-view and line-of-sight tests pass and its reaction time is over).
 *
 * Pure and deterministic (seeded Rng): the same sense gives the same command, so bot matches can be simulated in tests.
 * Difficulty = the `Skill` table below (reaction time, aim speed and error, recoil control, memory, hearing, shooting discipline).
 */
export type { BotLevel } from './protocol.ts';
export { BOT_LEVELS, isBotLevel } from './protocol.ts';

export interface Skill {
  /** Seconds between first seeing an enemy and the first shot (plus up to `reactionJitter` more). */
  reaction: number;
  reactionJitter: number;
  /** Fastest view turn (rad/s). */
  turn: number;
  /** Aim error amplitude (rad); a new random offset is drawn every `noiseEvery` seconds. */
  aimNoise: number;
  noiseEvery: number;
  /** Extra error factor while the bot itself is moving. */
  moveNoise: number;
  /** Height above the enemy's feet the bot aims at (m): 1.0 belly, 1.25 upper chest, 1.45 neck/head. */
  aimHeight: number;
  /** How much of the weapon's view kick the bot pulls against (0 none, 1 perfect). */
  recoilControl: number;
  /** Share of the enemy's velocity the bot leads by. */
  lead: number;
  /** Sight: distance (m), half field of view (rad) and how often it looks (every n ticks). */
  viewDist: number;
  fov: number;
  senseEvery: number;
  /** Seconds an enemy that went out of sight is still remembered (the bot goes to where it was). */
  memory: number;
  /** Hearing: distance of gunshots / footsteps it notices (m); 0 = deaf. */
  hearShots: number;
  hearSteps: number;
  /** Fires when the aim is within this many body-widths of the enemy (1 = on the body, higher = sloppier). */
  fireTol: number;
  /** Ticks of a burst and of the pause after it (automatic weapons). */
  burst: [number, number];
  pause: [number, number];
  /** Chance per burst that the bot stands still to shoot (accurate) instead of moving. */
  counterStrafe: number;
  /** Crouches for long fights; scopes the sniper rifle. */
  crouchFar: boolean;
  scope: boolean;
  /** Buys armour, kits and the better weapons; saves money in poor rounds. */
  buySmart: boolean;
  /** Looks for enemies near the bomb before defusing; holds back while the clock allows. */
  defuseCare: boolean;
  /** Follows up on sounds and where it lost an enemy. */
  hunts: boolean;
  /** Seconds a teammate's sighting is still news to this bot (team radio); 0 = does not listen. */
  comms: number;
}

export const SKILLS: Record<BotLevel, Skill> = {
  easy: {
    reaction: 0.8,
    reactionJitter: 0.4,
    turn: 1.9,
    aimNoise: 0.05,
    noiseEvery: 0.3,
    moveNoise: 1.6,
    aimHeight: 1.0,
    recoilControl: 0,
    lead: 0,
    viewDist: 30,
    fov: 0.8,
    senseEvery: 6,
    memory: 1.5,
    hearShots: 22,
    hearSteps: 0,
    fireTol: 2.4,
    burst: [10, 20],
    pause: [6, 16],
    counterStrafe: 0.05,
    crouchFar: false,
    scope: false,
    buySmart: false,
    defuseCare: false,
    hunts: false,
    comms: 0,
  },
  medium: {
    reaction: 0.42,
    reactionJitter: 0.25,
    turn: 4,
    aimNoise: 0.022,
    noiseEvery: 0.35,
    moveNoise: 1.25,
    aimHeight: 1.2,
    recoilControl: 0.55,
    lead: 0.5,
    viewDist: 42,
    fov: 1.0,
    senseEvery: 4,
    memory: 4,
    hearShots: 45,
    hearSteps: 8,
    fireTol: 1.5,
    burst: [5, 9],
    pause: [6, 11],
    counterStrafe: 0.55,
    crouchFar: false,
    scope: false,
    buySmart: true,
    defuseCare: true,
    hunts: true,
    comms: 5,
  },
  hard: {
    reaction: 0.3,
    reactionJitter: 0.18,
    turn: 5,
    aimNoise: 0.016,
    noiseEvery: 0.5,
    moveNoise: 1,
    aimHeight: 1.3,
    recoilControl: 0.8,
    lead: 0.6,
    viewDist: 58,
    fov: 1.2,
    senseEvery: 2,
    memory: 8,
    hearShots: 70,
    hearSteps: 14,
    fireTol: 1,
    burst: [3, 6],
    pause: [4, 8],
    counterStrafe: 1,
    crouchFar: true,
    scope: true,
    buySmart: true,
    defuseCare: true,
    hunts: true,
    comms: 9,
  },
};

/** Names the bots play under (neutral first names, readable in Turkish and English). */
export const BOT_NAMES = ['Kaan', 'Deniz', 'Ece', 'Mert', 'Ada', 'Arda', 'Selin', 'Burak', 'Defne', 'Emre', 'Naz', 'Ozan', 'Lale', 'Umut', 'Irmak', 'Tuna', 'Mira', 'Baran', 'Su', 'Alp'];

export type DummyMode = 'stand' | 'crouch' | 'strafe' | 'patrol';

// ----------------------------------------------------------------------------------------------------------------- the world it senses

export interface BotGun {
  id: WeaponId;
  mag: number;
  reserve: number;
}

export interface BotEnemy {
  id: number;
  x: number;
  y: number;
  z: number;
  crouch: number;
  vx: number;
  vz: number;
  /** Horizontal distance to the bot. */
  d: number;
}

export interface BotMate {
  id: number;
  x: number;
  z: number;
  /** Planting or defusing right now. */
  acting: boolean;
  bomb: boolean;
}

export interface BotSound {
  x: number;
  z: number;
  d: number;
  kind: 'shot' | 'step';
}

export interface BotSense {
  time: number;
  tick: number;
  id: number;
  team: Team;
  /** Same for every bot of a team in a round (picks the site to attack). */
  planSeed: number;
  /** This bot's index among the bots of its team (spreads the defenders over the sites). */
  mateIndex: number;
  me: {
    x: number;
    y: number;
    z: number;
    ey: number;
    vx: number;
    vz: number;
    yaw: number;
    pitch: number;
    crouch: number;
    hp: number;
    armor: number;
    helmet: boolean;
    kit: boolean;
    bomb: boolean;
    money: number;
    slot: number;
    primary: BotGun | null;
    secondary: BotGun | null;
    shots: number;
    reloading: boolean;
    acting: 'plant' | 'defuse' | null;
    canBuy: boolean;
  };
  round: {
    no: number;
    phase: RoundPhase;
    /** Seconds left in the phase. */
    left: number;
    bomb: 'none' | 'carried' | 'dropped' | 'planted' | 'defused' | 'exploded';
    bombX: number;
    bombY: number;
    bombZ: number;
    site: SiteId | null;
    /** Seconds until the planted bomb explodes. */
    explodeIn: number;
  };
  /** Living enemies (their positions are only to be used after `los` says the bot can see them). */
  enemies: BotEnemy[];
  los: (id: number) => boolean;
  heard: BotSound[];
  mates: BotMate[];
  /** The latest enemy a teammate has in sight or saw (team radio), if any. */
  intel: { x: number; z: number; t: number } | null;
}

export interface BotWorld {
  map: MapDef;
  nav: Nav;
  boxes: readonly Box[];
}

export interface BotCmd {
  mx: number;
  mz: number;
  yaw: number;
  pitch: number;
  b: number;
  slot: number;
}

export interface BotOut {
  cmd: BotCmd;
  buys: BuyItem[];
}

// ----------------------------------------------------------------------------------------------------------------- brain state

interface Seen {
  first: number;
  last: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  crouch: number;
  /** Personal extra reaction time of this sighting. */
  jit: number;
}

export interface BotBrain {
  level: BotLevel | 'dummy';
  skill: Skill;
  rng: Rng;
  /** Offsets the sensing ticks so bots do not all look in the same tick. */
  offset: number;
  yaw: number;
  pitch: number;
  round: number;
  roundAt: number;
  site: SiteId;
  post: { x: number; z: number } | null;
  postRound: number;
  route: number[];
  routeGoal: number;
  routeAt: number;
  progress: { x: number; z: number; t: number };
  /** Time of the last `steer` call: a bot that was standing still on purpose is not stuck. */
  steerAt: number;
  unstick: { until: number; dir: number };
  seen: Map<number, Seen>;
  noise: { yaw: number; pitch: number; until: number };
  burst: { left: number; pause: number; stand: boolean; toggle: boolean };
  strafe: { dir: number; until: number };
  heard: { x: number; z: number; t: number } | null;
  bought: number;
  buyAt: number;
  scan: number;
  reloadTick: number;
  holdCrouch: boolean;
  /** Dummy targets only. */
  dummy: { mode: DummyMode; post: { x: number; z: number }; post2: { x: number; z: number } | null; leg: number } | null;
}

export function createBrain(level: BotLevel, seed: number, offset = 0): BotBrain {
  const rng = createRng(seed);
  return {
    level,
    skill: SKILLS[level],
    rng,
    offset,
    yaw: 0,
    pitch: 0,
    round: -1,
    roundAt: 0,
    site: 'A',
    post: null,
    postRound: -1,
    route: [],
    routeGoal: -1,
    routeAt: -100,
    progress: { x: 0, z: 0, t: 0 },
    steerAt: -100,
    unstick: { until: 0, dir: 1 },
    seen: new Map(),
    noise: { yaw: 0, pitch: 0, until: 0 },
    burst: { left: 0, pause: 0, stand: false, toggle: false },
    strafe: { dir: 1, until: 0 },
    heard: null,
    bought: -1,
    buyAt: 0,
    scan: rng.next() * 6.28,
    reloadTick: -100,
    holdCrouch: false,
    dummy: null,
  };
}

/** A shooting-range target: it never shoots, only stands, crouches, strafes or walks between two points, and faces the player. */
export function createDummy(mode: DummyMode, seed: number, post: { x: number; z: number }, post2: { x: number; z: number } | null): BotBrain {
  const b = createBrain('easy', seed);
  b.level = 'dummy';
  b.dummy = { mode, post, post2, leg: 0 };
  return b;
}

const rand = (rng: Rng, lo: number, hi: number): number => lo + rng.next() * (hi - lo);
const randInt = (rng: Rng, r: [number, number]): number => Math.round(rand(rng, r[0], r[1]));
const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

// ----------------------------------------------------------------------------------------------------------------- shopping

/** What a bot buys with its money this round (the server checks every item again, like for a person). */
export function chooseBuys(
  level: BotLevel,
  team: Team,
  me: { money: number; armor: number; helmet: boolean; kit: boolean; primary: WeaponId | null; secondary: WeaponId | null },
  roundNo: number,
  rng: Rng,
): BuyItem[] {
  const out: BuyItem[] = [];
  let money = me.money;
  const smart = SKILLS[level].buySmart;
  const take = (item: BuyItem, price: number): void => {
    out.push(item);
    money -= price;
  };
  const rifle: WeaponId = team === 'attackers' ? 'volk' : 'talon';
  const rp = WEAPONS[rifle].price;
  // Smart bots keep their money in a poor round (hard bots most of the time) so the next round can be a full buy.
  const save = smart && !me.primary && roundNo > 2 && money < 2300 && rng.next() < (level === 'hard' ? 0.6 : 0.3);
  if (!save) {
    if (!me.primary) {
      const reserve = smart ? 1000 : 0;
      if (level === 'hard' && money >= 4750 + 1000 && rng.next() < 0.3) take('longbow', 4750);
      else if (money >= rp + reserve) take(rifle, rp);
      else if (money >= 1500 + (smart ? 650 : 0)) take('hornet', 1500);
      else if (money >= 1200 + (smart ? 650 : 0) && rng.next() < 0.5) take('breacher', 1200);
      else if (money >= 700 + (smart ? 650 : 0) && me.secondary === 'viper') take('judge', 700);
    }
    if (me.armor < 100) {
      if (!me.helmet && money >= 1000 && smart) take('kevlar_helmet', 1000);
      else if (money >= 650 && (smart || rng.next() < 0.5)) take('kevlar', 650);
    } else if (!me.helmet && smart && money >= 350) take('kevlar_helmet', 350);
  }
  if (team === 'defenders' && !me.kit && smart && money >= 400) take('kit', 400);
  return out;
}

// ----------------------------------------------------------------------------------------------------------------- navigation

interface Steer {
  wx: number;
  wz: number;
  arrived: boolean;
}

/** One step along the walk graph toward (gx, gz). Plans again when the goal changes, every few seconds, or when it got stuck. */
function steer(br: BotBrain, s: BotSense, world: BotWorld, gx: number, gy: number, gz: number, arriveR: number): Steer {
  const nodes = world.nav.nodes;
  const me = s.me;
  const g = nearestNode(nodes, gx, gy, gz);
  if (g !== br.routeGoal || s.time - br.routeAt > 3 || br.route.length === 0) {
    br.route = path(nodes, nearestNode(nodes, me.x, me.y, me.z), g);
    br.routeGoal = g;
    br.routeAt = s.time;
  }
  while (br.route.length > 1) {
    const n = nodes[br.route[0] as number] as NavNode;
    if (Math.hypot(n.x - me.x, n.z - me.z) < 0.9) br.route.shift();
    else break;
  }
  const dGoal = Math.hypot(gx - me.x, gz - me.z);
  if (dGoal < arriveR) return { wx: 0, wz: 0, arrived: true };
  const next = nodes[br.route[Math.min(1, br.route.length - 1)] as number] ?? nodes[g];
  if (!next) return { wx: 0, wz: 0, arrived: true };
  let dx = next.x - me.x;
  let dz = next.z - me.z;
  const l = Math.hypot(dx, dz);
  if (l < 0.05) {
    // On the last node: walk straight to the goal.
    dx = gx - me.x;
    dz = gz - me.z;
  }
  const len = Math.hypot(dx, dz) || 1;
  // Progress watch: forget an edge the bot cannot get across and plan again (only while it was walking all the time).
  if (s.time - br.steerAt > 0.3 || Math.hypot(me.x - br.progress.x, me.z - br.progress.z) > 1) br.progress = { x: me.x, z: me.z, t: s.time };
  else if (s.time - br.progress.t > 2.2) {
    const a = br.route[0];
    const b = br.route[1];
    if (a !== undefined && b !== undefined) {
      const n = nodes[a] as NavNode;
      n.next = n.next.filter((j) => j !== b);
    }
    br.route = [];
    br.progress.t = s.time;
    br.unstick = { until: s.time + 0.5, dir: br.rng.next() < 0.5 ? -1 : 1 };
  }
  br.steerAt = s.time;
  return { wx: dx / len, wz: dz / len, arrived: false };
}

/** Random walkable ground node of a rectangle, or the nearest node to its middle. */
function pickNode(br: BotBrain, world: BotWorld, x0: number, z0: number, x1: number, z1: number): { x: number; z: number } {
  const list = nodesIn(world.nav.nodes, x0, z0, x1, z1);
  const i = list.length ? (list[Math.floor(br.rng.next() * list.length)] as number) : nearestNode(world.nav.nodes, (x0 + x1) / 2, 0, (z0 + z1) / 2);
  const n = world.nav.nodes[i] as NavNode;
  return { x: n.x, z: n.z };
}

// ----------------------------------------------------------------------------------------------------------------- the brain

function newRound(br: BotBrain, s: BotSense, world: BotWorld): void {
  br.round = s.round.no;
  br.roundAt = s.time;
  br.yaw = s.me.yaw;
  br.pitch = 0;
  br.seen.clear();
  br.heard = null;
  br.route = [];
  br.routeGoal = -1;
  br.post = null;
  br.burst = { left: 0, pause: 0, stand: false, toggle: false };
  br.buyAt = s.time + rand(br.rng, 0.4, 4);
  br.holdCrouch = br.skill.crouchFar && br.rng.next() < 0.4;
  br.progress = { x: s.me.x, z: s.me.z, t: s.time };
  // Attackers go for one site together (all bots of the team draw the same); defenders spread over both.
  br.site = s.team === 'attackers' ? (s.planSeed % 2 === 0 ? 'A' : 'B') : s.mateIndex % 2 === 0 ? 'A' : 'B';
  void world;
}

function siteRect(world: BotWorld, id: SiteId): { x0: number; z0: number; x1: number; z1: number } {
  return (world.map.sites.find((x) => x.id === id) ?? (world.map.sites[0] as { x0: number; z0: number; x1: number; z1: number }));
}

/** The guard / escort position of this round, chosen once. */
function roundPost(br: BotBrain, s: BotSense, world: BotWorld): { x: number; z: number } {
  if (br.post && br.postRound === s.round.no) return br.post;
  const r = siteRect(world, br.site);
  const grow = s.team === 'defenders' ? 3 : -1.5;
  br.post = pickNode(br, world, r.x0 - grow, r.z0 - grow, r.x1 + grow, r.z1 + grow);
  br.postRound = s.round.no;
  return br.post;
}

function gunReady(g: BotGun | null): boolean {
  return !!g && (g.mag > 0 || g.reserve > 0);
}

function viewPitch(me: { ey: number }, tx: number, ty: number, tz: number, mx: number, mz: number): number {
  return Math.atan2(ty - me.ey, Math.hypot(tx - mx, tz - mz) || 1);
}

export function thinkBot(br: BotBrain, s: BotSense, world: BotWorld): BotOut {
  if (br.dummy) return thinkDummy(br, s, world);
  const sk = br.skill;
  const me = s.me;
  const buys: BuyItem[] = [];
  if (s.round.no !== br.round) newRound(br, s, world);

  // ---- shopping (a moment after the round starts, like a person opening the menu)
  if (me.canBuy && br.bought !== s.round.no && s.time >= br.buyAt) {
    br.bought = s.round.no;
    buys.push(
      ...chooseBuys(
        br.level as BotLevel,
        s.team,
        { money: me.money, armor: me.armor, helmet: me.helmet, kit: me.kit, primary: me.primary ? me.primary.id : null, secondary: me.secondary ? me.secondary.id : null },
        s.round.no,
        br.rng,
      ),
    );
  }

  const frozen = s.round.phase === 'buy' || s.round.phase === 'half' || me.acting !== null;
  const over = s.round.phase === 'end' || s.round.phase === 'over';

  // ---- perception
  const enemyById = new Map<number, BotEnemy>();
  for (const e of s.enemies) enemyById.set(e.id, e);
  for (const id of br.seen.keys()) if (!enemyById.has(id)) br.seen.delete(id);
  if ((s.tick + br.offset) % sk.senseEvery === 0 && !over) {
    for (const e of s.enemies) {
      if (e.d > sk.viewDist) continue;
      if (e.d > 4 && Math.abs(angleDiff(yawTo(e.x - me.x, e.z - me.z), br.yaw)) > sk.fov) continue;
      if (!s.los(e.id)) continue;
      const prev = br.seen.get(e.id);
      const fresh = prev !== undefined && s.time - prev.last < 0.6;
      br.seen.set(e.id, {
        first: fresh ? (prev as Seen).first : s.time,
        last: s.time,
        x: e.x,
        y: e.y,
        z: e.z,
        vx: e.vx,
        vz: e.vz,
        crouch: e.crouch,
        jit: fresh ? (prev as Seen).jit : rand(br.rng, 0, sk.reactionJitter),
      });
    }
  }
  for (const [id, z] of br.seen) if (s.time - z.last > sk.memory) br.seen.delete(id);
  // Sounds: the nearest one the bot is able to hear becomes a place to look at.
  for (const h of s.heard) {
    const range = h.kind === 'shot' ? sk.hearShots : sk.hearSteps;
    if (h.d > range) continue;
    if (!br.heard || s.time - br.heard.t > 0.4 || h.d < Math.hypot(br.heard.x - me.x, br.heard.z - me.z)) {
      // A sound gives only a rough place: the error grows with the distance.
      br.heard = { x: h.x + (br.rng.next() - 0.5) * h.d * 0.25, z: h.z + (br.rng.next() - 0.5) * h.d * 0.25, t: s.time };
    }
  }

  // ---- who is shot at: the nearest enemy that was in sight a moment ago and for long enough (the reaction time)
  let target: (Seen & { id: number; d: number }) | null = null;
  let noticed: (Seen & { id: number }) | null = null;
  for (const [id, z] of br.seen) {
    if (s.time - z.last > 0.5) continue;
    if (s.time - z.first < sk.reaction + z.jit) {
      noticed = { ...z, id };
      continue;
    }
    const d = Math.hypot(z.x - me.x, z.z - me.z);
    if (!target || d < target.d) target = { ...z, id, d };
  }
  // The last place an enemy was seen (the bot goes there when it has lost sight).
  let lost: Seen | null = null;
  if (!target && !noticed)
    for (const z of br.seen.values()) if (!lost || z.last > lost.last) lost = z;
  const gunHeld = me.slot === SLOT.PRIMARY ? me.primary : me.slot === SLOT.SECONDARY ? me.secondary : null;

  // ---- what the bot wants to do
  let wx = 0;
  let wz = 0;
  let lookYaw: number | null = null;
  let useBtn = false;
  let hold = false;
  const dToBomb = Math.hypot(s.round.bombX - me.x, s.round.bombZ - me.z);
  const planted = s.round.bomb === 'planted';
  const inSite = siteAt(world.map, me.x, me.z, me.y);
  const engagedNear = target !== null && target.d < 14;

  if (over || s.round.phase === 'buy' || s.round.phase === 'half') {
    hold = true;
  } else if (me.acting) {
    // Busy planting or defusing: stand still, finish unless an enemy is on the bot.
    hold = true;
    useBtn = !engagedNear;
  } else if (s.team === 'attackers') {
    if (planted) {
      // After the plant: guard the bomb from a place that sees it.
      if (!br.post || br.postRound !== -2) {
        for (let tries = 0; tries < 6; tries++) {
          const cand = pickNode(br, world, s.round.bombX - 9, s.round.bombZ - 9, s.round.bombX + 9, s.round.bombZ + 9);
          br.post = cand;
          if (Math.hypot(cand.x - s.round.bombX, cand.z - s.round.bombZ) > 3) break;
        }
        br.postRound = -2;
      }
      const p = br.post as { x: number; z: number };
      const m = steer(br, s, world, p.x, 0, p.z, 1.5);
      if (m.arrived) {
        hold = true;
        lookYaw = yawTo(0 - me.x, -40 - me.z);
      } else {
        wx = m.wx;
        wz = m.wz;
      }
    } else if (s.round.bomb === 'dropped' && !me.bomb && isNearestMate(s, s.round.bombX, s.round.bombZ)) {
      const m = steer(br, s, world, s.round.bombX, s.round.bombY, s.round.bombZ, 0.5);
      wx = m.wx;
      wz = m.wz;
    } else if (me.bomb) {
      const r = siteRect(world, br.site);
      const cx = (r.x0 + r.x1) / 2;
      const cz = (r.z0 + r.z1) / 2;
      if (inSite && !engagedNear && s.round.phase === 'live') {
        useBtn = true;
        hold = true;
      } else {
        const m = steer(br, s, world, cx, 0, cz, 0.6);
        wx = m.wx;
        wz = m.wz;
      }
    } else if (sk.hunts && lost && s.time - lost.last < sk.memory && !target) {
      const m = steer(br, s, world, lost.x, lost.y, lost.z, 2);
      wx = m.wx;
      wz = m.wz;
      if (m.arrived) hold = true;
    } else if (sk.hunts && br.heard && s.time - br.heard.t < 5 && Math.hypot(br.heard.x - me.x, br.heard.z - me.z) > 6 && !target && s.round.phase === 'live' && s.time - br.roundAt > 12) {
      const m = steer(br, s, world, br.heard.x, 0, br.heard.z, 3);
      wx = m.wx;
      wz = m.wz;
      lookYaw = yawTo(br.heard.x - me.x, br.heard.z - me.z);
    } else {
      const p = roundPost(br, s, world);
      const m = steer(br, s, world, p.x, 0, p.z, 1.5);
      if (m.arrived) hold = true;
      else {
        wx = m.wx;
        wz = m.wz;
      }
    }
  } else {
    // Defenders.
    if (planted) {
      const another = s.mates.some((o) => o.acting && Math.hypot(o.x - s.round.bombX, o.z - s.round.bombZ) < 3);
      let nearEnemy = false;
      for (const z of br.seen.values()) if (s.time - z.last < 2.5 && Math.hypot(z.x - s.round.bombX, z.z - s.round.bombZ) < 16) nearEnemy = true;
      // Careful bots wait for a clear bomb while there is time; the others run in.
      const waitForClear = sk.defuseCare && nearEnemy && s.round.explodeIn > (me.kit ? 14 : 19);
      if (dToBomb < 1.35 && !another && !waitForClear && !engagedNear) {
        useBtn = true;
        hold = true;
      } else if (another || waitForClear) {
        const m = steer(br, s, world, s.round.bombX, s.round.bombY, s.round.bombZ, another ? 4 : 13);
        if (m.arrived) {
          hold = true;
          lookYaw = yawTo(s.round.bombX - me.x, s.round.bombZ - me.z);
        } else {
          wx = m.wx;
          wz = m.wz;
        }
      } else {
        const m = steer(br, s, world, s.round.bombX, s.round.bombY, s.round.bombZ, 0.5);
        wx = m.wx;
        wz = m.wz;
      }
    } else if (!target && rotateTo(br, s, world)) {
      // Rotating: the new post was picked, `roundPost` below leads there.
      const p = roundPost(br, s, world);
      const m = steer(br, s, world, p.x, 0, p.z, 1.2);
      if (m.arrived) hold = true;
      else {
        wx = m.wx;
        wz = m.wz;
      }
    } else if (!target && sk.comms > 0 && s.intel && s.time - s.intel.t < 2.5 && Math.hypot(s.intel.x - me.x, s.intel.z - me.z) > 9) {
      // A teammate has the attackers in sight: close in on them together instead of waiting alone.
      const m = steer(br, s, world, s.intel.x, 0, s.intel.z, 8);
      if (m.arrived) hold = true;
      else {
        wx = m.wx;
        wz = m.wz;
      }
      lookYaw = yawTo(s.intel.x - me.x, s.intel.z - me.z);
    } else if (sk.hunts && lost && s.time - lost.last < sk.memory * 0.6 && !target) {
      const m = steer(br, s, world, lost.x, lost.y, lost.z, 2);
      wx = m.wx;
      wz = m.wz;
      if (m.arrived) hold = true;
    } else if (sk.hunts && br.heard && s.time - br.heard.t < 4 && !target) {
      // Look at the sound; hard bots also go a few steps toward it.
      lookYaw = yawTo(br.heard.x - me.x, br.heard.z - me.z);
      if (br.level === 'hard' && Math.hypot(br.heard.x - me.x, br.heard.z - me.z) > 7) {
        const m = steer(br, s, world, br.heard.x, 0, br.heard.z, 5);
        wx = m.wx;
        wz = m.wz;
      } else hold = true;
    } else {
      const p = roundPost(br, s, world);
      const m = steer(br, s, world, p.x, 0, p.z, 1.2);
      if (m.arrived) hold = true;
      else {
        wx = m.wx;
        wz = m.wz;
      }
    }
  }

  // ---- fighting: aim, strafe and shoot
  let yawWant: number;
  let pitchWant: number;
  let fire = false;
  let reload = false;
  let crouch = false;
  let aimBtn = false;
  const moving = Math.hypot(me.vx, me.vz) > 1;
  if (br.noise.until < s.time) {
    const amp = sk.aimNoise * (moving ? sk.moveNoise : 1);
    br.noise = { yaw: (br.rng.next() - 0.5) * 2 * amp, pitch: (br.rng.next() - 0.5) * 2 * amp, until: s.time + sk.noiseEvery * rand(br.rng, 0.6, 1.4) };
  }

  if (target && !over) {
    const age = s.time - target.last;
    // Aim at where the enemy is now (a little ahead of what the bot last saw, as far as its skill leads).
    const tx = target.x + target.vx * age * sk.lead;
    const tz = target.z + target.vz * age * sk.lead;
    const ty = target.y + sk.aimHeight - target.crouch * 0.45;
    const idealYaw = yawTo(tx - me.x, tz - me.z);
    const idealPitch = viewPitch(me, tx, ty, tz, me.x, me.z);
    let ry = 0;
    let rp = 0;
    if (gunHeld && sk.recoilControl > 0) {
      const [a, b] = recoilOffset(WEAPONS[gunHeld.id], me.shots);
      ry = a * sk.recoilControl;
      rp = b * sk.recoilControl;
    }
    yawWant = idealYaw + ry + br.noise.yaw;
    pitchWant = idealPitch - rp + br.noise.pitch;
    const d = Math.max(1, target.d);
    const errYaw = Math.abs(angleDiff(idealYaw, br.yaw));
    const errPitch = Math.abs(idealPitch - br.pitch);
    const tol = Math.atan2(0.3, d) * sk.fireTol + 0.012;
    const aligned = Math.hypot(errYaw, errPitch) < tol;
    const heldDef = gunHeld ? WEAPONS[gunHeld.id] : null;
    const canShoot = !!heldDef && gunHeld !== null && gunHeld.mag > 0 && !me.reloading && me.slot !== SLOT.BOMB;
    if (heldDef && gunHeld && heldDef.id === 'longbow' && sk.scope && d > 12) aimBtn = true;
    if (aligned && canShoot && heldDef) {
      if (br.burst.left > 0) {
        fire = true;
        br.burst.left--;
        if (br.burst.left === 0) br.burst.pause = heldDef.auto ? randInt(br.rng, sk.pause) : Math.max(randInt(br.rng, sk.pause), Math.round(heldDef.interval / DT));
      } else if (br.burst.pause > 0) br.burst.pause--;
      else {
        br.burst.left = heldDef.auto ? randInt(br.rng, sk.burst) : 1 + Math.floor(br.rng.next() * 2);
        br.burst.stand = br.rng.next() < sk.counterStrafe;
      }
    } else if (br.burst.pause > 0) br.burst.pause--;
    // Semi-automatic weapons need the button released between shots.
    if (fire && heldDef && !heldDef.auto) {
      br.burst.toggle = !br.burst.toggle;
      fire = br.burst.toggle;
    }
    // Movement in a fight: stand still to shoot when the skill says so, otherwise strafe; attackers keep pushing when far.
    if (s.time > br.strafe.until) br.strafe = { dir: br.rng.next() < 0.5 ? -1 : 1, until: s.time + rand(br.rng, 0.4, 1.3) };
    const shooting = fire || br.burst.left > 0;
    if (me.acting || useBtn || (shooting && br.burst.stand)) {
      wx = 0;
      wz = 0;
    } else {
      const toX = (tx - me.x) / d;
      const toZ = (tz - me.z) / d;
      const sideX = -toZ * br.strafe.dir;
      const sideZ = toX * br.strafe.dir;
      const push = s.team === 'attackers' && d > 14 ? 0.5 : s.team === 'attackers' && d < 5 ? -0.3 : 0;
      wx = sideX * 0.8 + toX * push;
      wz = sideZ * 0.8 + toZ * push;
      if (br.level === 'easy') {
        // Easy bots run at the enemy.
        wx = toX * 0.5 + sideX * 0.5;
        wz = toZ * 0.5 + sideZ * 0.5;
      }
    }
    if (sk.crouchFar && d > 22 && !moving) crouch = true;
    hold = false;
    if (gunHeld && gunHeld.mag === 0 && gunHeld.reserve > 0) reload = true;
  } else {
    br.burst.left = 0;
    if (br.burst.pause > 0) br.burst.pause--;
    if (noticed && !over) {
      // Has just seen someone: turns toward them but cannot shoot yet.
      yawWant = yawTo(noticed.x - me.x, noticed.z - me.z);
      pitchWant = viewPitch(me, noticed.x, noticed.y + 1.2, noticed.z, me.x, me.z);
      if (!me.acting) {
        wx *= 0.4;
        wz *= 0.4;
      }
    } else if (lookYaw !== null) {
      yawWant = lookYaw;
      pitchWant = 0;
    } else if (wx !== 0 || wz !== 0) {
      yawWant = yawTo(wx, wz);
      pitchWant = 0;
    } else {
      // Holding a position: a slow sweep around the way the enemy will come from.
      br.scan += DT * 0.7;
      const base = s.team === 'defenders' ? Math.PI : 0;
      yawWant = base + Math.sin(br.scan) * 0.9;
      pitchWant = 0;
    }
    if (hold && br.holdCrouch && !me.acting && !useBtn) crouch = true;
    if (gunHeld && gunHeld.reserve > 0 && (gunHeld.mag === 0 || (sk.buySmart && gunHeld.mag < WEAPONS[gunHeld.id].mag * 0.4 && s.tick - br.reloadTick > 90))) reload = true;
  }

  // ---- aim: the view follows the wish at the bot's own turn speed, like a mouse hand
  const maxStep = sk.turn * DT * (target ? 1 : 0.7);
  const stepYaw = clamp(angleDiff(yawWant, br.yaw) * 0.4, -maxStep, maxStep);
  const stepPitch = clamp((pitchWant - br.pitch) * 0.4, -maxStep, maxStep);
  br.yaw += stepYaw;
  br.pitch = clamp(br.pitch + stepPitch, -1.2, 1.2);

  // ---- movement relative to the view
  let mx = 0;
  let mz = 0;
  let b = 0;
  if (!frozen && (wx !== 0 || wz !== 0)) {
    const fx = -Math.sin(br.yaw);
    const fz = -Math.cos(br.yaw);
    mz = wx * fx + wz * fz;
    mx = wx * Math.cos(br.yaw) + wz * -Math.sin(br.yaw);
    const l = Math.hypot(mx, mz);
    if (l > 1) {
      mx /= l;
      mz /= l;
    }
  }
  // After a stuck spell: a short hop and sidestep to get past the corner.
  if (s.time < br.unstick.until && !frozen) {
    mx = br.unstick.dir;
    if (me.vx === 0 && me.vz === 0) b |= BTN.JUMP;
  }
  if (fire) b |= BTN.FIRE;
  if (aimBtn && !moving) b |= BTN.AIM;
  if (useBtn) b |= BTN.USE;
  if (crouch) b |= BTN.CROUCH;
  if (reload && s.tick - br.reloadTick > 20) {
    b |= BTN.RELOAD;
    br.reloadTick = s.tick;
  }
  if (br.unstick.until < s.time && !frozen && (wx !== 0 || wz !== 0) && !target && br.rng.next() < 0.004) b |= BTN.JUMP;

  // ---- weapon in hand: the primary while it has ammo, else the pistol
  let slot = -1;
  if (!me.acting && me.slot !== SLOT.BOMB) {
    const want = gunReady(me.primary) ? SLOT.PRIMARY : gunReady(me.secondary) ? SLOT.SECONDARY : SLOT.KNIFE;
    if (me.slot !== want) slot = want;
  }
  return { cmd: { mx, mz, yaw: br.yaw, pitch: br.pitch, b, slot }, buys };
}

/**
 * Defenders follow the fight: a teammate's sighting (radio) or a gunshot heard near the other site sends the bot there for the rest of
 * the round. Returns true when the bot has (just) moved to the other site.
 */
function rotateTo(br: BotBrain, s: BotSense, world: BotWorld): boolean {
  if (s.team !== 'defenders' || s.round.phase !== 'live') return false;
  const sk = br.skill;
  let at: { x: number; z: number } | null = null;
  if (sk.comms > 0 && s.intel && s.time - s.intel.t < sk.comms) at = s.intel;
  else if (sk.hunts && br.heard && s.time - br.heard.t < 3) at = br.heard;
  if (!at) return false;
  let best: SiteId | null = null;
  let bd = 26;
  for (const site of world.map.sites) {
    const d = Math.hypot(at.x - (site.x0 + site.x1) / 2, at.z - (site.z0 + site.z1) / 2);
    if (d < bd) {
      bd = d;
      best = site.id;
    }
  }
  if (!best || best === br.site) return false;
  br.site = best;
  br.post = null;
  br.route = [];
  return true;
}

/** Is this bot the attacker closest to a point (the one that fetches a dropped bomb)? */
function isNearestMate(s: BotSense, x: number, z: number): boolean {
  const mine = Math.hypot(s.me.x - x, s.me.z - z);
  for (const o of s.mates) if (Math.hypot(o.x - x, o.z - z) < mine - 0.01) return false;
  return true;
}

// ----------------------------------------------------------------------------------------------------------------- shooting-range targets

function thinkDummy(br: BotBrain, s: BotSense, world: BotWorld): BotOut {
  const d = br.dummy as NonNullable<BotBrain['dummy']>;
  const me = s.me;
  if (br.round < 0) {
    br.round = 0;
    br.yaw = me.yaw;
    br.progress = { x: me.x, z: me.z, t: s.time };
  }
  // Face the nearest player (a target stands the way a target should: looking at the shooter).
  let near: BotEnemy | null = null;
  for (const e of s.enemies) if (!near || e.d < near.d) near = e;
  let yawWant = br.yaw;
  if (near && near.d < 70) yawWant = yawTo(near.x - me.x, near.z - me.z);
  const stepYaw = clamp(angleDiff(yawWant, br.yaw) * 0.25, -0.12, 0.12);
  br.yaw += stepYaw;
  br.pitch = 0;
  let mx = 0;
  let mz = 0;
  let b = 0;
  if (d.mode === 'crouch') b |= BTN.CROUCH;
  if (d.mode === 'strafe') {
    if (s.time > br.strafe.until) br.strafe = { dir: -br.strafe.dir || 1, until: s.time + rand(br.rng, 1.2, 2.8) };
    // A wall or a box in the way: turn around (checked twice a second against the distance walked).
    if (s.time - br.progress.t > 0.5) {
      if (Math.hypot(me.x - br.progress.x, me.z - br.progress.z) < 0.5) br.strafe = { dir: -br.strafe.dir, until: s.time + rand(br.rng, 1.2, 2.8) };
      br.progress = { x: me.x, z: me.z, t: s.time };
    }
    mx = br.strafe.dir;
  } else if (d.mode === 'patrol' && d.post2) {
    const goal = d.leg === 0 ? d.post2 : d.post;
    const m = steer(br, s, world, goal.x, 0, goal.z, 1);
    if (m.arrived) d.leg = d.leg === 0 ? 1 : 0;
    else {
      const fx = -Math.sin(br.yaw);
      const fz = -Math.cos(br.yaw);
      mz = m.wx * fx + m.wz * fz;
      mx = m.wx * Math.cos(br.yaw) + m.wz * -Math.sin(br.yaw);
    }
  }
  return { cmd: { mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1), yaw: br.yaw, pitch: br.pitch, b, slot: -1 }, buys: [] };
}
