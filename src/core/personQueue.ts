export type PersonLoader<T> = (userIds: readonly string[]) => Promise<ReadonlyMap<string, T>>;

const ACCOUNT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** After a failed question the same people are asked for again after these waits, so a face that stays on the screen still gets its answer. */
const AGAIN_MS = [3_000, 15_000, 60_000];

/**
 * Collects the people asked for in the same frame into one question. Only real accounts are asked about: a computer player or a sample person has no
 * account id, and one such id would make the server refuse the question for everybody in it.
 */
export function createPersonQueue<T>(answer: (found: Record<string, T | null>) => void, later: (run: () => void, ms: number) => unknown = setTimeout) {
  let loader: PersonLoader<T> | null = null;
  let queue = new Set<string>();
  /** People whose question is on its way or waits for its next try. */
  const asked = new Set<string>();
  let scheduled = false;

  async function load(ids: readonly string[], tries: number): Promise<void> {
    if (!loader) return ids.forEach((id) => asked.delete(id));
    try {
      const found = await loader(ids);
      answer(Object.fromEntries(ids.map((id) => [id, found.get(id) ?? null])));
    } catch {
      // Not an error worth showing: the plain picture stays until the next try.
      const wait = AGAIN_MS[tries];
      if (wait !== undefined) return void later(() => void load(ids, tries + 1), wait);
    }
    ids.forEach((id) => asked.delete(id));
  }

  return {
    register(fn: PersonLoader<T> | null): void {
      loader = fn;
    },
    ask(userId: string): void {
      if (!ACCOUNT.test(userId) || asked.has(userId)) return;
      asked.add(userId);
      queue.add(userId);
      if (scheduled) return;
      scheduled = true;
      later(() => {
        scheduled = false;
        const ids = [...queue];
        queue = new Set();
        void load(ids, 0);
      }, 0);
    },
  };
}
