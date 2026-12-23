import { BODY, HALF, LEVELS } from './rules.ts';
import { bladeAt, LEAN, pillarAt, turnBetween, wallEdge, type Control, type Run } from './sim.ts';

/*
 * The game's own rider: it looks at the next obstacle and presses the same buttons as a person. It proves that a drawn road can be ridden
 * (`layout.ts`), rides as the rival courier and drives the pictures of the store. It only reads the run it steers.
 */
export function autopilot(): (g: Run) => Control {
  let held = 0;
  return (g) => {
    const { obstacles } = g.layout;
    if (g.mode === 'rail') {
      const o = obstacles.find((x) => x.kind === 'blade' && x.s > g.s - 1.2);
      if (!o || o.kind !== 'blade' || o.s - g.s > g.speed * 0.95) return {};
      const blade = bladeAt(o, g.time, LEVELS[g.layout.setup.level].moving);
      // Stay above the rail and lean to the side that is furthest from the blade.
      const best = [0, -1, 1].reduce((a, b) => (Math.abs(turnBetween(b * LEAN, blade)) > Math.abs(turnBetween(a * LEAN, blade)) + 0.05 ? b : a), blade > 0.6 ? -1 : blade < -0.6 ? 1 : 0);
      const pick = o.at === 0 ? (best === 0 ? 1 : best) : best;
      return { steer: pick };
    }
    if (g.mode !== 'road') return {};
    const next = obstacles.find((x) => (x.kind === 'gap' ? x.end : x.s) > g.s - 1.2 && x.kind !== 'blade');
    if (!next || next.kind === 'blade') return hold(g, 0);
    const far = next.s - g.s;
    const when = g.time + Math.max(0, far) / g.speed;
    if (next.kind === 'gap') return { ...hold(g, g.x > 3.6 ? 3 : g.x < -3.6 ? -3 : g.x), jump: far < 5 && g.h === 0 };
    if (next.kind === 'hurdle') return { ...hold(g, g.x > 3.6 ? 3 : g.x < -3.6 ? -3 : g.x), jump: far < g.speed * 0.36 && g.h === 0 };
    if (next.kind === 'wall') return hold(g, (wallEdge(next, when) + next.side * (HALF - BODY)) / 2);
    const x = pillarAt(next, when);
    if (far > g.speed * 0.9 || held === 0) held = Math.abs(g.x - x) > 0.3 && Math.abs(x) < 1 ? (g.x > x ? 1 : -1) : x > 0 ? -1 : 1;
    return hold(g, (x + held * next.half + held * (HALF - BODY)) / 2);
  };
}

/** The button that brings the board to `x`. */
function hold(g: Run, x: number): Control {
  // It rolls on for a moment after the button is let go.
  const off = x - (g.x + g.dx * 0.1);
  return Math.abs(off) < 0.28 ? {} : { steer: off > 0 ? 1 : -1 };
}
