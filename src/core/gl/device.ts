/**
 * How strong a phone is, read from the name of its graphics chip, so that a 3D view starts at a level the phone can carry instead of finding that out while
 * somebody uses it. Only a first guess: `governor.ts` watches the pace and `memory.ts` remembers what came of it. Pure.
 */
export type Strength = 'low' | 'medium' | 'high';
export const STRENGTHS: readonly Strength[] = ['low', 'medium', 'high'];
export const weaker = (a: Strength, b: Strength): Strength => (STRENGTHS.indexOf(a) < STRENGTHS.indexOf(b) ? a : b);
export const below = (s: Strength): Strength => STRENGTHS[Math.max(0, STRENGTHS.indexOf(s) - 1)]!;

const num = (s: string, re: RegExp): number | null => {
  const m = re.exec(s);
  return m ? Number(m[1]) : null;
};

/** `gpu`: what the phone calls its graphics chip. An unknown Android chip is taken for a weak one: starting too low looks fine, starting too high stutters. */
export function strengthOf(gpu: string, os: string): Strength {
  const s = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software/.test(s)) return 'low';
  const apple = num(s, /apple a(\d+)/);
  // iPhone 14 Pro and later; iPhone 11 to 14; older
  if (apple !== null) return apple >= 16 ? 'high' : apple >= 13 ? 'medium' : 'low';
  if (/apple m\d/.test(s)) return 'high';
  const adreno = num(s, /adreno\D*(\d{3})/);
  if (adreno !== null) return adreno >= 830 || (adreno >= 740 && adreno < 800) ? 'high' : adreno >= 640 ? 'medium' : 'low';
  if (/immortalis/.test(s)) return 'high';
  const mali = num(s, /mali-g(\d+)/);
  if (mali !== null) {
    const cores = num(s, /mc(\d+)/) ?? 0;
    if (mali >= 715 && cores >= 7) return 'high';
    if (mali >= 600) return cores >= 4 || cores === 0 ? 'medium' : 'low';
    return mali >= 76 && mali < 100 ? 'medium' : 'low';
  }
  const xclipse = num(s, /xclipse (\d+)/);
  if (xclipse !== null) return xclipse >= 940 ? 'high' : 'medium';
  if (/maleoon|dxt-\d\d/.test(s)) return 'medium';
  return os === 'ios' || os === 'web' ? 'medium' : 'low';
}
