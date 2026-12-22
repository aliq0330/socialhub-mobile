/** Ten-pin scoring, also for short matches: the last frame of a match gives the extra balls. Pure. */
export type Frame = readonly number[];

export const isStrike = (f: Frame): boolean => f[0] === 10;
export const isSpare = (f: Frame): boolean => f.length > 1 && f[0] !== 10 && f[0]! + f[1]! === 10;

/** Has this frame had all its balls? */
export function complete(f: Frame, last: boolean): boolean {
  if (!last) return isStrike(f) || f.length >= 2;
  return f.length >= 3 || (f.length === 2 && f[0]! + f[1]! < 10);
}

/** Running total after every frame; null = the bonus balls are still to come. */
export function totals(frames: readonly Frame[]): (number | null)[] {
  const out: (number | null)[] = [];
  let sum: number | null = 0;
  frames.forEach((f, i) => {
    const last = i === frames.length - 1;
    const next = frames.slice(i + 1).flat();
    const own = f.reduce((a, x) => a + x, 0);
    let v: number | null = null;
    if (complete(f, last)) {
      if (last) v = own;
      else if (isStrike(f)) v = next.length >= 2 ? 10 + next[0]! + next[1]! : null;
      else if (isSpare(f)) v = next.length >= 1 ? 10 + next[0]! : null;
      else v = own;
    }
    sum = v === null || sum === null ? null : sum + v;
    out.push(sum);
  });
  return out;
}

/** What is certain so far: every pin counts, and the bonus of balls that were thrown. This is what decides the ranking. */
export function points(frames: readonly Frame[]): number {
  return frames.reduce((sum, f, i) => {
    const own = f.reduce((a, x) => a + x, 0);
    if (i === frames.length - 1) return sum + own;
    const next = frames.slice(i + 1).flat();
    return sum + own + (isStrike(f) ? (next[0] ?? 0) + (next[1] ?? 0) : isSpare(f) ? (next[0] ?? 0) : 0);
  }, 0);
}

/** How the sheet writes a ball: X, /, - or the number. */
export function mark(f: Frame, i: number, last: boolean): string {
  const n = f[i];
  if (n === undefined) return '';
  const fresh = i === 0 || (last && (i === 1 ? f[0] === 10 : f[1] === 10 && f[0] === 10 || isSpare(f)));
  if (n === 10 && fresh) return 'X';
  if (!fresh && n + f[i - 1]! === 10) return '/';
  return n === 0 ? '-' : String(n);
}
/** Strikes one after another up to the last ball. */
export function rowOf(frames: readonly Frame[]): number {
  let n = 0;
  for (const [i, f] of [...frames.entries()].reverse()) {
    if (f.length === 0) continue;
    if (i === frames.length - 1) { for (const x of [...f].reverse()) { if (x !== 10) return n; n += 1; } continue; }
    if (!isStrike(f)) return n;
    n += 1;
  }
  return n;
}
