import { createRuntime, type VenueRuntime } from '../venue-core/runtime.ts';
import type { ParticipantIdentity } from '../venue-core/types.ts';

/** Deterministic clock + ids so tests never depend on real time. */
export function testRuntime(start = 1_000_000): VenueRuntime & { advance(ms: number): void } {
  let now = start;
  let n = 0;
  const base = createRuntime({ now: () => now, newId: (prefix) => `${prefix}_${++n}` });
  return Object.assign(base, {
    advance(ms: number) {
      now += ms;
    },
  });
}

export function user(id: string, extra: Partial<ParticipantIdentity> = {}): ParticipantIdentity {
  return { userId: id, displayName: id.toUpperCase(), avatar: { userId: id, avatarId: null }, ...extra };
}
