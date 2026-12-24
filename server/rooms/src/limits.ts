/** Token buckets, one per socket. Lost when the object sleeps, which only happens when nobody is sending. */
export type Buckets = Map<string, { tokens: number; at: number }>;

export function take(buckets: Buckets, id: string, perSecond: number, burst: number): boolean {
  const now = Date.now();
  const b = buckets.get(id) ?? { tokens: burst, at: now };
  b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 1000) * perSecond);
  b.at = now;
  buckets.set(id, b);
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}
