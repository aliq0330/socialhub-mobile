/**
 * How much memory JavaScript itself holds, in MB: `heap` its objects, `outside` what hangs on them (typed arrays, native handles). The phone tells an
 * app in Expo Go nothing about the rest, but with this it is known on which side memory grows. Empty where the engine does not say (a browser). Pure.
 */
export function scriptMemory(): Record<string, string> {
  try {
    const stats = (globalThis as { HermesInternal?: { getInstrumentedStats?(): Record<string, unknown> } }).HermesInternal?.getInstrumentedStats?.();
    if (!stats) return {};
    const mb = (...keys: string[]): number => Math.round(keys.reduce((n, k) => n + (typeof stats[k] === 'number' ? (stats[k] as number) : 0), 0) / 1e6);
    return { heap: String(mb('js_heapSize')), outside: String(mb('js_externalBytes', 'js_mallocSizeEstimate')) };
  } catch {
    return {};
  }
}
