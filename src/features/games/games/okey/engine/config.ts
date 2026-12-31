import type { GameConfig, Mode } from './types.ts';
import { DEFAULT_HANDS } from './types.ts';

/** `null` when the combination is allowed, else a stable reason. Folding (katlama) exists only in 101. */
export function configError(c: GameConfig): 'bad_mode' | 'fold_not_in_classic' | 'bad_hands' | null {
  if (c.mode !== 'classic' && c.mode !== 'e101') return 'bad_mode';
  if (c.mode === 'classic' && c.fold) return 'fold_not_in_classic';
  if (!Number.isInteger(c.hands) || c.hands < 1 || c.hands > 9) return 'bad_hands';
  return null;
}

export function makeConfig(mode: Mode, opts: Partial<Omit<GameConfig, 'mode'>> = {}): GameConfig {
  return {
    mode, team: opts.team ?? false, fold: mode === 'e101' ? opts.fold ?? false : false, assisted: opts.assisted ?? false, hands: opts.hands ?? DEFAULT_HANDS,
    ...(mode === 'e101' && opts.strict ? { strict: true } : {}), ...(mode === 'e101' && opts.record ? { record: true } : {}),
  };
}

/** All 12 supported table kinds (classic: team x help = 4; 101: team x fold x help = 8). Anything else cannot be selected. */
export function allCombinations(): GameConfig[] {
  const out: GameConfig[] = [];
  for (const team of [false, true]) for (const assisted of [false, true]) out.push(makeConfig('classic', { team, assisted }));
  for (const team of [false, true]) for (const fold of [false, true]) for (const assisted of [false, true]) out.push(makeConfig('e101', { team, fold, assisted }));
  return out;
}

/** A stable key for filters and for keeping scores/history of different combinations apart. */
export function comboKey(c: GameConfig): string {
  return [c.mode, c.team ? 'team' : 'solo', c.mode === 'e101' ? (c.fold ? 'fold' : 'nofold') : 'nofold', c.assisted ? 'help' : 'nohelp'].join(':');
}

export function sameCombo(a: GameConfig, b: GameConfig): boolean { return comboKey(a) === comboKey(b); }
