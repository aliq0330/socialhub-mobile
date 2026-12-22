import { useEffect } from 'react';
import { create } from 'zustand';

export type PersonLoader<T> = (userIds: readonly string[]) => Promise<ReadonlyMap<string, T>>;

/**
 * One small fact about people that round pictures in lists need (their face, their frame). A feature registers how to read it; shared
 * components only ask by user id, so they never depend on a feature. Requests made in the same frame go out as one query, and answers
 * are kept for the run of the app. `null` = asked and unknown (nothing there, or not visible to me).
 */
export function createPersonCache<T>() {
  const useStore = create<{ known: Record<string, T | null> }>(() => ({ known: {} }));
  let loader: PersonLoader<T> | null = null;
  let queue = new Set<string>();
  let scheduled = false;

  async function flush() {
    scheduled = false;
    const ids = [...queue];
    queue = new Set();
    if (!loader || ids.length === 0) return;
    try {
      const found = await loader(ids);
      useStore.setState((s) => {
        const known = { ...s.known };
        for (const id of ids) known[id] = found.get(id) ?? null;
        return { known };
      });
    } catch {
      // A missing answer is not an error worth showing: the plain picture stays, and the next screen asks again.
    }
  }

  return {
    register(fn: PersonLoader<T> | null): void {
      loader = fn;
    },
    /** Remember something already known (my own, right after changing it). */
    remember(userId: string, value: T | null): void {
      useStore.setState((s) => ({ known: { ...s.known, [userId]: value } }));
    },
    useOf(userId: string | null | undefined): T | null {
      const known = useStore((s) => (userId ? s.known[userId] : undefined));
      useEffect(() => {
        if (!userId || known !== undefined) return;
        queue.add(userId);
        if (!scheduled) {
          scheduled = true;
          setTimeout(() => void flush(), 0);
        }
      }, [userId, known]);
      return known ?? null;
    },
  };
}
