import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { cueFor, kmh, type CueId } from './engine/session.ts';
import type { EventType, Run } from './engine/sim.ts';

/** What the display around the ride shows. The loop hands a new frame over ten times a second; every part of the display follows only its own numbers. */
export interface HudFrame {
  /** `home` and `result` show no display at all. */
  mode: 'home' | 'intro' | 'play' | 'result';
  time: number;
  kmh: number;
  /** Lives left, or `null` in a race (falls are endless there). */
  lives: number | null;
  energy: number;
  push: boolean;
  /** Share of the course behind the rider and behind the rival (`null`: there is none). */
  way: number;
  rival: number | null;
  sparks: number;
  rail: boolean;
  down: boolean;
  cue: CueId | null;
  /** 3, 2, 1, 0 = go. */
  count: number | null;
  /** Obstacles passed since the last fall, and sparks since the last break. */
  streak: number;
}

export const EMPTY_HUD: HudFrame = { mode: 'home', time: 0, kmh: 0, lives: null, energy: 0, push: false, way: 0, rival: null, sparks: 0, rail: false, down: false, cue: null, count: null, streak: 0 };

export const useRideHud = create<{ frame: HudFrame }>(() => ({ frame: EMPTY_HUD }));
export const showHud = (frame: HudFrame): void => useRideHud.setState({ frame });

/** Only a change in what `pick` returns redraws the caller. */
export function useHudPart<T extends object>(pick: (f: HudFrame) => T): T {
  return useRideHud(useShallow((s) => pick(s.frame)));
}

/** Obstacles passed since the last fall. */
export function streakOf(g: Run): number {
  let n = 0;
  for (let i = g.events.length - 1; i >= 0; i -= 1) {
    const { type } = g.events[i]!;
    if (type === 'fall') break;
    if (type === 'near') n += 1;
  }
  return n;
}

export function frameOf(g: Run, more: Pick<HudFrame, 'mode' | 'count' | 'rival'> & { lives: boolean; hints: boolean }): HudFrame {
  return {
    mode: more.mode, count: more.count, rival: more.rival, time: g.finish ?? g.time, kmh: kmh(g.speed), lives: more.lives ? Math.max(0, g.lives - g.falls + (g.mode === 'over' ? 0 : 1)) : null,
    energy: Math.round(g.energy), push: g.push > 0, way: Math.min(1, Math.round((g.s / g.course.length) * 200) / 200), sparks: g.sparks, rail: g.mode === 'rail', down: g.mode === 'down' || g.mode === 'over',
    cue: more.hints && more.mode === 'play' ? cueFor(g) : null, streak: streakOf(g),
  };
}

/** Hands on every event of a run exactly once. */
export function eventReader(): (g: Run, tell: (type: EventType) => void) => void {
  let run: Run | null = null;
  let seen = 0;
  return (g, tell) => {
    if (g !== run) { run = g; seen = 0; }
    for (; seen < g.events.length; seen += 1) tell(g.events[seen]!.type);
  };
}
