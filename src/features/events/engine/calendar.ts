import type { EventItem } from './types.ts';

/** Local-time calendar helpers for the agenda. A key is `YYYY-MM-DD` in the viewer's time zone. */

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const startOfDay = (ms: number): number => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const addDays = (ms: number, days: number): number => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12).getTime();
};

export interface DayGroup {
  key: string;
  /** Noon of the day, safe to format. */
  at: number;
  events: EventItem[];
}

/** Events grouped by the day they start, earliest day first and earliest event first inside a day. */
export function groupByDay(events: readonly EventItem[]): DayGroup[] {
  const map = new Map<string, DayGroup>();
  for (const e of [...events].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))) {
    const ms = Date.parse(e.startsAt);
    const key = dayKey(ms);
    const group = map.get(key) ?? { key, at: addDays(startOfDay(ms), 0), events: [] };
    group.events.push(e);
    map.set(key, group);
  }
  return [...map.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
}

export interface Cell {
  key: string;
  at: number;
  day: number;
  inMonth: boolean;
}

/** Weeks (arrays of 7 cells) covering a month; `weekStartsOn` 1 = Monday, 0 = Sunday. `month` is 0-based. */
export function monthGrid(year: number, month: number, weekStartsOn: 0 | 1 = 1): Cell[][] {
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weekCount = Math.ceil((offset + daysInMonth) / 7);
  let cursor = addDays(first.getTime(), -offset);
  const weeks: Cell[][] = [];
  for (let w = 0; w < weekCount; w += 1) {
    const week: Cell[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(cursor);
      week.push({ key: dayKey(cursor), at: cursor, day: d.getDate(), inMonth: d.getMonth() === month });
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** The 7 days of the week that contains `ms`. */
export function weekDays(ms: number, weekStartsOn: 0 | 1 = 1): Cell[] {
  const d = new Date(ms);
  const offset = (d.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(startOfDay(ms), -offset);
  return Array.from({ length: 7 }, (_, i) => {
    const at = addDays(start, i);
    return { key: dayKey(at), at, day: new Date(at).getDate(), inMonth: true };
  });
}

/** How many events start on each day key. */
export function countsByDay(events: readonly EventItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of events) {
    const key = dayKey(Date.parse(e.startsAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
