import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect } from 'react';
import { create } from 'zustand';

import { ALL_STARS, BEST_KEY, improveBest, NO_BEST, parseBest, starCount, type BestTable } from './engine/best';
import { isCourse, isLevel, isRider, type CourseId, type LevelId, type RiderId } from './engine/rules';
import type { RunResult } from './engine/session';
import { addRun, EMPTY_STATS, parseStats, STATS_KEY, type SubwayStats } from './engine/stats';

/*
 * What this phone remembers of the game: best times and stars per course and level, run counters, and the course, level and courier chosen last.
 * AsyncStorage only; a failure never matters to the game.
 */
export interface RideChoice { course: CourseId; level: LevelId; rider: RiderId }
const FIRST_CHOICE: RideChoice = { course: 'canyon', level: 'easy', rider: 'meltem' };
const CHOICE_KEY = 'games.solo.subway.choice.v1';

function parseChoice(raw: string | null): RideChoice {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<Record<keyof RideChoice, unknown>> | null;
    return { course: isCourse(v?.course) ? v.course : FIRST_CHOICE.course, level: isLevel(v?.level) ? v.level : FIRST_CHOICE.level, rider: isRider(v?.rider) ? v.rider : FIRST_CHOICE.rider };
  } catch {
    return FIRST_CHOICE;
  }
}

interface Kept { table: BestTable; stats: SubwayStats; choice: RideChoice; read: boolean }
const useKept = create<Kept>(() => ({ table: NO_BEST, stats: EMPTY_STATS, choice: FIRST_CHOICE, read: false }));
const save = (key: string, value: unknown): void => void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

let asked = false;
function load(): void {
  if (asked) return;
  asked = true;
  Promise.all([BEST_KEY, STATS_KEY, CHOICE_KEY].map((k) => AsyncStorage.getItem(k).catch(() => null)))
    .then(([best, stats, choice]) => useKept.setState({ table: parseBest(best), stats: parseStats(stats), choice: parseChoice(choice ?? null), read: true }))
    .catch(() => useKept.setState({ read: true }));
}

/** Best times and stars; `all` is every star there is. */
export function useSubwayBest(): { table: BestTable; stars: number; all: number } {
  useEffect(load, []);
  const table = useKept((s) => s.table);
  return { table, stars: starCount(table), all: ALL_STARS };
}

/** Writes a run down; answers true when it is a new best time. */
export function recordRun(result: RunResult): boolean {
  const { table, stats } = useKept.getState();
  const next = improveBest(table, result);
  const counted = addRun(stats, result);
  useKept.setState({ table: next.table, stats: counted });
  if (next.table !== table) save(BEST_KEY, next.table);
  save(STATS_KEY, counted);
  return next.isNew;
}

/** The course, level and courier chosen last, and whether this phone's memory was read. */
export function useRideChoice(): { choice: RideChoice; read: boolean; choose: (patch: Partial<RideChoice>) => void } {
  useEffect(load, []);
  const choice = useKept((s) => s.choice);
  const read = useKept((s) => s.read);
  const choose = useCallback((patch: Partial<RideChoice>) => {
    const next = { ...useKept.getState().choice, ...patch };
    useKept.setState({ choice: next });
    save(CHOICE_KEY, next);
  }, []);
  return { choice, read, choose };
}
