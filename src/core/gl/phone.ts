/**
 * What a phone can carry in 3D, told from the name of its graphics chip (docs/GAME-PERFORMANCE.md). Pure: no React, no storage, tested under
 * `node --test`. The name is only the first guess; the games measure behind their loading screen and `phoneMemory.ts` keeps what they found.
 */
export const PHONE_CLASSES = ['weak', 'middle', 'strong'] as const;
export type PhoneClass = (typeof PHONE_CLASSES)[number];

/**
 * The class of a chip by the name its driver gives ("Apple A13 GPU", "Adreno (TM) 610", "Mali-G52 MC2"); null: a name we do not know.
 * weak: about the picture of a phone of 2018, or a cheap one of 2021-2023. middle: good phones of 2019-2022. strong: newer good ones.
 */
export function classOfChip(name: string): PhoneClass | null {
  const n = name.toLowerCase();
  const apple = /apple a(\d+)/.exec(n);
  if (apple) return Number(apple[1]) <= 12 ? 'weak' : Number(apple[1]) <= 15 ? 'middle' : 'strong';
  if (/apple m\d/.test(n)) return 'strong';
  const adreno = /adreno\D*(\d{3})/.exec(n);
  if (adreno) {
    const k = Number(adreno[1]);
    if (k >= 740) return 'strong';
    if (k >= 720) return 'middle';
    if (k >= 700) return k >= 710 ? 'middle' : 'weak';
    return k >= 630 ? 'middle' : 'weak';
  }
  if (/immortalis/.test(n)) return 'strong';
  const mali = /mali-g(\d+)/.exec(n);
  if (mali) {
    const k = Number(mali[1]);
    // Two digits up to 2021, three from then on; the cores behind the name ("MC2") matter as much as the name.
    const said = /m[cp](\d+)/.exec(n)?.[1];
    const cores = Number(said ?? 4);
    if (k >= 710) return cores >= 7 ? 'strong' : 'middle';
    if (k >= 600) return cores >= 4 ? 'middle' : 'weak';
    if (k >= 100) return 'weak';
    // Mali-G77 and G78 were only built with seven cores and more, and most drivers do not say how many.
    return (k >= 76 && cores >= 8) || (k >= 77 && said === undefined) ? 'middle' : 'weak';
  }
  if (/mali/.test(n)) return 'weak';
  const xclipse = /xclipse (\d+)/.exec(n);
  if (xclipse) return Number(xclipse[1]) >= 900 ? 'strong' : 'middle';
  if (/maleoon|dxt-\d\d/.test(n)) return 'middle';
  if (/powervr|sgx|tegra|videocore|swiftshader|llvmpipe|software/.test(n)) return 'weak';
  return null;
}

/** The name of a chip as a short word ("Adreno_610", "Apple_A14"), to count by; empty when the phone does not say. */
export const chipWord = (name: string): string =>
  name.replace(/^ANGLE \((?:[^,]*, )?/i, '').replace(/\((tm|r)\)|\bgpu\b/gi, ' ').replace(/[^A-Za-z0-9.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);

/** One class down (weak stays weak). */
export const classBelow = (c: PhoneClass): PhoneClass => (c === 'strong' ? 'middle' : 'weak');

/**
 * The class a phone is taken for: what a game found out, but never more than one class under what its chip promises. Two slow matches on a hot phone made an
 * iPhone 14 Pro a "weak" phone for two weeks, and every 3D view soft and slow (2027-01-02).
 */
export function foundClass(promised: PhoneClass, found: PhoneClass): PhoneClass {
  const least = PHONE_CLASSES.indexOf(classBelow(promised));
  return PHONE_CLASSES[Math.min(PHONE_CLASSES.indexOf(promised), Math.max(least, PHONE_CLASSES.indexOf(found)))]!;
}

/** Real pixels a 3D picture may have on such a phone when it has to stay fluent. A phone screen of today has about 2.5 to 3.5 million. */
export const PIXEL_BUDGET: Readonly<Record<PhoneClass, number>> = { weak: 480_000, middle: 1_050_000, strong: 2_300_000 };

/** Share of the screen's own sharpness (each side) that brings a view of `size` points under `budget` pixels; never over 1, never a blur (under a third). */
export function shareFor(size: { w: number; h: number }, screenRatio: number, budget: number): number {
  const all = size.w * size.h * screenRatio * screenRatio;
  if (!(all > budget)) return 1;
  return Math.max(1 / 3, Math.round(Math.sqrt(budget / all) * 100) / 100);
}

/** After this long a phone that was found slow gets another chance (it may only have been hot, or full of other work). */
const FORGET_MS = 14 * 24 * 3600 * 1000;

/** Reads what `phoneMemory.ts` keeps: "chip:middle" (from the chip's name) or "slow:weak:<when>" (a game was too slow). */
export function readFinding(text: string | null, now: number): { is: PhoneClass; slow: boolean } | null {
  const [kind, is, when] = (text ?? '').split(':');
  if (!PHONE_CLASSES.includes(is as PhoneClass)) return null;
  if (kind === 'chip') return { is: is as PhoneClass, slow: false };
  const age = now - Number(when);
  return kind === 'slow' && age >= 0 && age < FORGET_MS ? { is: is as PhoneClass, slow: true } : null;
}
