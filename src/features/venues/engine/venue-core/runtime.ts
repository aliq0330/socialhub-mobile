/** Injected so the engine is deterministic in tests and has no hidden globals. */
export interface VenueRuntime {
  now(): number;
  newId(prefix: string): string;
}

export function createRuntime(overrides: Partial<VenueRuntime> = {}): VenueRuntime {
  let counter = 0;
  return {
    now: () => Date.now(),
    newId: (prefix) => {
      counter += 1;
      return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    },
    ...overrides,
  };
}
