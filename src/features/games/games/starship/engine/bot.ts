import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { length } from '../../../kit/physics/num.ts';

import { nextTouch } from './jobs.ts';
import { worldAt } from './places.ts';
import type { World } from './world.ts';
import { BTN, COLD_STEP, FLAG, PANEL, REACH, SAY, TALK, TIME, doorNear, talkWord, usable, ventNear, ventsFrom, view, wordOf, type State, type View } from './sim.ts';

/**
 * A computer on board. It decides from `view` alone, so it knows what a person in its seat would know: whom it saw where, who stood next to the ice.
 * Its memory is a flat list of numbers: `s3` = how much seat 3 is suspected, `r3` / `k3` = the room and the time it was last seen in.
 */
type Memory = Record<string, number>;
const SKILL: Readonly<Record<BotLevel, { react: number; slow: number; notice: number; lie: number; sure: number }>> = {
  easy: { react: 40, slow: 1.7, notice: 0.55, lie: 0.3, sure: 4.2 }, medium: { react: 20, slow: 1.15, notice: 0.62, lie: 0.6, sure: 4.2 }, hard: { react: 9, slow: 0.9, notice: 0.64, lie: 0.9, sure: 4.3 },
};
const EVERY = 5;

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const me = s.men[seat]!;
  // the hand keeps its last movement between two thoughts
  if ((s.k + seat) % EVERY !== 0 && m.x !== undefined) return [m.x, m.z ?? 0, m.b ?? 0, m.w ?? 0];
  const v = view(s, seat);
  const w = worldAt(s.at);
  // round the crossing that is under water, or about to be
  const ways = w.ways(s.flood);
  const skill = SKILL[level];
  let word = 0;
  let [x, z, hold] = [0, 0, false];
  const speak = (w: number): void => { word = w; };

  if (v.ph === 'play') {
    m.spoke = 0; m.voted = 0;
    if (me.role === 0 || me.out !== 0) watch(w, v, m, skill.notice, s.k);
    const go = me.role === 1 && me.out === 0 ? hunt(w, v, m, skill, s.k, rand, speak) : work(w, v, m, skill, s.k, rand, speak);
    if (go) { const d = me.ghost ? straight(me, go) : ways.to(me.x, me.z, go[0], go[1]); if (d) [x, z] = [Math.round(d[0] * 100), Math.round(d[1] * 100)]; }
    hold = m.hold === 1;
    // stuck against somebody or a locked door: a step aside now and then
    if (x !== 0 || z !== 0) { const moved = length(me.x - (m.px ?? 0), me.z - (m.pz ?? 0)); m.stuck = moved < 0.08 ? (m.stuck ?? 0) + 1 : 0; if (m.stuck > 6 && rand() < 0.5) [x, z] = [z, -x]; }
    m.px = me.x; m.pz = me.z;
  } else if ((v.ph === 'talk' || v.ph === 'vote') && me.out === 0) table(w, v, m, skill, s.k, rand, speak);

  if (word > 0) { m.turn = ((m.turn ?? 0) + 1) & 3; m.w = wordOf(word, m.turn); }
  m.x = x; m.z = z; m.b = hold ? BTN.use : 0;
  return [m.x, m.z, m.b, m.w ?? 0];
}

const straight = (me: { x: number; z: number }, to: readonly [number, number]): readonly [number, number] | null => { const [dx, dz] = [to[0] - me.x, to[1] - me.z]; const l = length(dx, dz); return l < 0.3 ? null : [dx / l, dz / l]; };
const others = (v: View): number[] => v.men.flatMap((p, i) => (p && i !== v.me && !(p.f & FLAG.ghost) ? [i] : []));

/** What a member of the crew remembers of what is in sight. */
function watch(w: World, v: View, m: Memory, notice: number, k: number): void {
  for (const i of others(v)) {
    const p = v.men[i]!;
    m[`r${i}`] = w.roomAt(p.x, p.z);
    m[`k${i}`] = k;
    if (p.f & FLAG.scan) m[`s${i}`] = -6;
    if (length(p.x - v.own!.x, p.z - v.own!.z) < 4) m[`w${i}`] = (m[`w${i}`] ?? 0) + 1;
    for (const c of v.ice) if (length(p.x - c.x, p.z - c.z) < 2.6 && m[`n${i}`] !== c.seat) { m[`n${i}`] = c.seat; m[`s${i}`] = (m[`s${i}`] ?? 0) + 2.6 * notice; }
  }
  for (const [at, kind, by] of v.ev) if (at > (m.heard ?? 0) && by >= 0 && by !== v.me) { if (kind === 'freeze') m[`s${by}`] = 30; else if (kind === 'vent') m[`s${by}`] = Math.max(m[`s${by}`] ?? 0, 14 * notice); }
  for (const [at, kind, , , , n] of v.ev) if (at > (m.heard ?? 0) && kind === 'cry' && (v.me * 7 + at) % 3 === 0) { m.cry = n; m.cryTill = k + 360; }
  m.heard = v.ev.at(-1)?.[0] ?? m.heard ?? 0;
}

/** Uses what is here: opens it, then does it with a hand of ordinary speed. */
function handle(w: World, v: View, m: Memory, slow: number, k: number, rand: () => number, speak: (w: number) => void): void {
  const own = v.own!;
  m.hold = 0;
  if (own.at < 0) { speak(SAY.open); m.wait = k + Math.round((14 + rand() * 16) * slow); return; }
  if (own.at === PANEL.valve || own.at === PANEL.valve + 1) { m.hold = 1; return; }
  if (v.game && (w.jobs[own.at]?.kind === 'fuel' || w.jobs[own.at]?.kind === 'balance')) { m.hold = nextTouch(v.game, v.k).hold ? 1 : 0; return; }
  if (k < (m.wait ?? 0)) return;
  if (own.at === PANEL.lights) { const i = [0, 1, 2, 3, 4].find((b) => v.dark & (1 << b)); if (i !== undefined) speak(SAY.touch + i); m.wait = k + Math.round((12 + rand() * 12) * slow); return; }
  if (!v.game) return;
  const next = nextTouch(v.game, v.k);
  if (next.touch !== undefined) { speak(SAY.touch + next.touch); m.wait = k + Math.round((16 + rand() * 18) * slow); }
}

function work(w: World, v: View, m: Memory, skill: (typeof SKILL)['easy'], k: number, rand: () => number, speak: (w: number) => void): readonly [number, number] | null {
  const own = v.own!;
  const dead = own.out !== 0;
  if (!dead) {
    const found = v.ice.find((c) => length(c.x - own.x, c.z - own.z) < 5.5);
    if (found) {
      if (m.saw !== found.seat) { m.saw = found.seat; m.at0 = k + skill.react; }
      if (k >= (m.at0 ?? 0)) { if (length(found.x - own.x, found.z - own.z) < REACH.report - 0.3) speak(SAY.report); return [found.x, found.z]; }
    } else m.saw = -1;
    // somebody was seen freezing or crawling: to the alarm
    const caught = v.men.some((_, i) => (m[`s${i}`] ?? 0) >= 12 && v.out[i] === 0);
    if (caught && own.calls > 0 && v.melt === 0 && v.dark === 0) { if (length(own.x - w.table.x, own.z - w.table.z) < REACH.table - 0.2) { if (v.callIn === 0) speak(SAY.alarm); return null; } return [w.table.x, w.table.z + 2]; }
    if (v.melt > 0) {
      // the nearer valve; if somebody holds it already, the other one
      const d = w.valves.map((a) => w.ways().length(own.x, own.z, a.x, a.z));
      let n = d[0]! <= d[1]! ? 0 : 1;
      if (own.at !== PANEL.valve + n && v.valves & (1 << n)) n = 1 - n;
      if ((m.role ?? -1) < 0) m.role = rand();
      const a = w.valves[n]!;
      if (length(own.x - a.x, own.z - a.z) < REACH.use - 0.1) { handle(w, v, m, skill.slow, k, rand, speak); return null; }
      return [a.x, a.z];
    }
    if (v.dark !== 0 && (m.fixer ??= rand()) < 0.5) { if (length(own.x - w.light.x, own.z - w.light.z) < REACH.use - 0.1) { handle(w, v, m, skill.slow, k, rand, speak); return null; } return [w.light.x, w.light.z]; }
    if (v.dark === 0) delete m.fixer;
    // a trade: shafts are locked and doors watched in passing
    if (own.tool === 0 && own.at < 0) {
      const hole = own.skill === 1 ? ventNear(w, own, REACH.seal) : -1;
      if (hole >= 0 && !(v.sealed & (1 << hole))) { speak(SAY.seal); return null; }
      if (own.skill === 3 && k > (m.look ?? 0) && doorNear(w, own) >= 0) { m.look = k + 1500; speak(SAY.eye); return null; }
    }
    // some go and look where a cry came from
    if (m.cry !== undefined) {
      if (k > (m.cryTill ?? 0) || w.roomAt(own.x, own.z) === m.cry) delete m.cry;
      else { const at = w.jobs.find((j) => j.room === w.ids[m.cry!]); if (at) return [at.x, at.z]; }
    }
  }
  m.hold = 0;
  const open = v.jobs.filter((j) => !j.done);
  if (open.length === 0) return stroll(w, m, k, rand, own);
  // after a job one looks round for a while, as people do
  if (m.job !== undefined && !open.some((j) => j.at === m.job)) { delete m.job; delete m.goal; m.rest = k + Math.round((150 + rand() * 330) * skill.slow); }
  if (k < (m.rest ?? 0) && !dead) return stroll(w, m, k, rand, own);
  // the nearest job, kept until it is done
  if (m.job === undefined) m.job = open.map((j) => [j.at, w.ways().length(own.x, own.z, w.jobs[j.at]!.x, w.jobs[j.at]!.z) * (0.7 + rand() * 0.8)] as const).sort((a, b) => a[1] - b[1])[0]![0];
  const a = w.jobs[m.job]!;
  if (length(own.x - a.x, own.z - a.z) < REACH.use - 0.12) {
    if (own.at < 0 && usable(w, own, v.jobs, { dark: v.dark, melt: v.melt }, own.role, own.out) !== m.job) return [a.x, a.z];
    handle(w, v, m, skill.slow, k, rand, speak);
    return null;
  }
  return [a.x, a.z];
}

function stroll(w: World, m: Memory, k: number, rand: () => number, own: { x: number; z: number }): readonly [number, number] {
  if (m.goal === undefined || k > (m.until ?? 0) || length(own.x - w.jobs[m.goal]!.x, own.z - w.jobs[m.goal]!.z) < 0.9) { m.goal = Math.floor(rand() * w.jobs.length); m.until = k + 420; }
  return [w.jobs[m.goal]!.x, w.jobs[m.goal]!.z];
}

function hunt(w: World, v: View, m: Memory, skill: (typeof SKILL)['easy'], k: number, rand: () => number, speak: (w: number) => void): readonly [number, number] | null {
  const own = v.own!;
  m.hold = 0;
  const near = others(v).filter((i) => !v.mates.includes(i));
  const by = near.map((i) => [i, length(v.men[i]!.x - own.x, v.men[i]!.z - own.z)] as const).sort((a, b) => a[1] - b[1]);
  if (own.vent >= 0) {
    if (k < (m.wait ?? 0)) return null;
    const ways = ventsFrom(w, own.vent);
    if ((m.crawled ?? 0) === 0 && ways.length > 0) { m.crawled = 1; speak(SAY.crawl + ways[Math.floor(rand() * ways.length)]!); m.wait = k + 40; return null; }
    if ((near.length === 0 || k > (m.wait ?? 0) + 120) && !(v.sealed & (1 << own.vent))) { speak(SAY.vent); m.crawled = 0; m.calm = k + 200; m.wait = k + 20; }
    return null;
  }
  // alone with one of the crew: now
  if (own.cold === 0 && by.length === 1 && by[0]![1] < REACH.freeze - 0.15) {
    if (m.dare === undefined) m.dare = k + skill.react;
    if (k >= m.dare) { speak(SAY.freeze); delete m.dare; m.calm = k + 200; m.away = k + 150; delete m.goal; return null; }
  } else if (by.length !== 1) delete m.dare;
  if (own.sab === 0 && v.melt === 0 && v.dark === 0 && v.blink === 0 && rand() < 0.012 / skill.slow) {
    const what = rand();
    const here = Math.max(0, w.roomAt(near.length ? v.men[near[0]!]!.x : own.x, near.length ? v.men[near[0]!]!.z : own.z));
    speak(what < 0.3 ? SAY.lights : what < 0.58 ? SAY.melt : what < 0.68 ? SAY.drift : what < 0.78 && w.doorsOf(here) ? SAY.doors + here : what < 0.85 ? SAY.fake : what < 0.92 ? SAY.blink : SAY.mimic + Math.floor(rand() * (w.ids.length - w.halls.length)));
  }
  if (k < (m.away ?? 0)) {
    // from the ice: through the shaft if one is here and nobody looks, or simply far away
    const hole = ventNear(w, own);
    if (hole >= 0 && !(v.sealed & (1 << hole)) && near.length === 0) { speak(SAY.vent); m.crawled = 0; m.wait = k + 30; return null; }
    const vent = w.vents.map((a, i) => [i, length(a.x - own.x, a.z - own.z)] as const).sort((a, b) => a[1] - b[1])[0]!;
    if (vent[1] < 6 && near.length === 0) return [w.vents[vent[0]]!.x, w.vents[vent[0]]!.z];
  } else if (own.cold < 150 && by.length > 0 && by.length <= 2 && k > (m.calm ?? 0)) { const p = v.men[by[0]![0]]!; return [p.x, p.z]; }
  // otherwise like everybody else: from place to place, busy for a while
  if (m.goal === undefined) { m.goal = v.jobs[Math.floor(rand() * v.jobs.length)]?.at ?? 0; m.until = k + 900; }
  const a = w.jobs[m.goal]!;
  if (length(own.x - a.x, own.z - a.z) < REACH.use - 0.1) {
    if (own.at < 0) { if (m.pretend === undefined) { speak(SAY.open); m.pretend = k + 90 + Math.floor(rand() * 90); } }
    if (k > (m.pretend ?? 0)) { delete m.pretend; delete m.goal; speak(SAY.close); }
    return null;
  }
  if (k > (m.until ?? 0)) delete m.goal;
  return [a.x, a.z];
}

/** The meeting: says what it saw, listens, votes. */
function table(w: World, v: View, m: Memory, skill: (typeof SKILL)['easy'], k: number, rand: () => number, speak: (w: number) => void): void {
  const own = v.own!;
  const bad = own.role === 1;
  const live = v.men.flatMap((_, i) => (i !== v.me && v.out[i] === 0 ? [i] : []));
  if (m.met !== v.meet?.found || (m.metAt ?? 0) < k - 3000) {
    m.met = v.meet?.found ?? -1; m.metAt = k; m.told = 0; m.next = k + 50 + Math.floor(rand() * 160); m.list = 0;
    if (!bad && v.meet && v.meet.found >= 0) {
      // who was seen near that room not long ago
      for (const i of live) if (m[`r${i}`] === v.meet.room && k - (m[`k${i}`] ?? 0) < 700) m[`s${i}`] = (m[`s${i}`] ?? 0) + 1.3 * skill.notice;
      for (const i of live) if ((m[`w${i}`] ?? 0) > 40) m[`s${i}`] = (m[`s${i}`] ?? 0) - 1.2;
      // what the watcher saw at the door of that room, and how long ago the nurse says it was
      if (own.skill === 3 && own.eye >= 0 && w.ids.indexOf(w.doors[own.eye]!.room) === v.meet.room) for (const [at, i] of own.passed) if (k - at < 900 && live.includes(i)) m[`s${i}`] = (m[`s${i}`] ?? 0) + 1.5 * skill.notice;
    }
  }
  // what the others say counts a little; nobody believes their own accuser
  for (const [at, by, kind, who] of v.said) if (at > (m.list ?? 0) && by !== v.me) {
    const w = bad ? 0.5 : (m[`s${by}`] ?? 0) > 5 ? 0 : 0.75;
    if (TALK[kind] === 'suspect') { if (who === v.me) m[`s${by}`] = (m[`s${by}`] ?? 0) + 0.8; else m[`s${who}`] = (m[`s${who}`] ?? 0) + w; }
    if (TALK[kind] === 'traitorSeen') { if (who === v.me) m[`s${by}`] = (m[`s${by}`] ?? 0) + (bad ? 1 : 6); else m[`s${who}`] = (m[`s${who}`] ?? 0) + w * 4; }
    if (TALK[kind] === 'trust' || TALK[kind] === 'together') m[`s${who}`] = (m[`s${who}`] ?? 0) - w * 0.6;
  }
  m.list = v.said.at(-1)?.[0] ?? m.list ?? 0;
  const order = live.filter((i) => !v.mates.includes(i)).sort((a, b) => (m[`s${b}`] ?? 0) - (m[`s${a}`] ?? 0));
  const top = order[0];
  const sus = top === undefined ? 0 : (m[`s${top}`] ?? 0);

  if (k >= (m.next ?? 0) && (m.told ?? 0) < 3) {
    m.told = (m.told ?? 0) + 1;
    m.next = k + 110 + Math.floor(rand() * 200);
    const here = Math.max(0, w.roomAt(m.px ?? w.table.x, m.pz ?? w.table.z));
    if (!bad) {
      if (top !== undefined && sus >= 12) speak(talkWord('traitorSeen', top));
      else if (own.skill === 2 && m.told === 1 && v.meet && v.meet.found >= 0) speak(talkWord('cold', v.meet.found, Math.min(15, Math.round(v.meet.ago / COLD_STEP))));
      else if (top !== undefined && sus >= 2) speak(talkWord('suspect', top));
      else {
        const seen = live.filter((i) => k - (m[`k${i}`] ?? -9999) < 900 && (m[`r${i}`] ?? -1) >= 0);
        const i = seen[Math.floor(rand() * seen.length)];
        if (m.told === 1 || i === undefined) speak(m.told > 1 ? talkWord('unsure') : talkWord('was', 0, here));
        else speak((m[`w${i}`] ?? 0) > 60 ? talkWord('together', i) : talkWord('saw', i, Math.min(w.ids.length - 1, m[`r${i}`]!)));
      }
    } else if (m.told === 1) speak(talkWord('was', 0, Math.floor(rand() * (w.ids.length - w.halls.length))));
    else if (top !== undefined && rand() < skill.lie) speak(talkWord('suspect', order[Math.floor(rand() * Math.min(3, order.length))]!));
    else speak(talkWord('unsure'));
  }
  if (v.ph === 'vote' && !(own.vote !== -2) && (m.voted ?? 0) === 0) {
    if ((m.voteAt ?? 0) < k - 900) m.voteAt = k + 60 + Math.floor(rand() * 330);
    if (k < m.voteAt!) return;
    m.voted = 1;
    const enough = bad ? 1.4 : skill.sure;
    speak(top !== undefined && sus >= enough ? SAY.vote + top : SAY.skip);
  }
}
