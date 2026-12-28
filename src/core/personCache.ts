import { useEffect } from 'react';
import { create } from 'zustand';

import { createPersonQueue } from './personQueue';

export type { PersonLoader } from './personQueue';

/**
 * One small fact about people that round pictures in lists need (their face, their frame). A feature registers how to read it; shared
 * components only ask by user id, so they never depend on a feature. Requests made in the same frame go out as one query, and answers
 * are kept for the run of the app. `null` = asked and unknown (nothing there, or not visible to me).
 */
export function createPersonCache<T>() {
  const useStore = create<{ known: Record<string, T | null> }>(() => ({ known: {} }));
  // What is known already wins: my own frame, changed while the question was on its way, is newer than the answer.
  const queue = createPersonQueue<T>((found) => useStore.setState((s) => ({ known: { ...found, ...s.known } })));

  return {
    register: queue.register,
    /** Remember something already known (my own, right after changing it). */
    remember(userId: string, value: T | null): void {
      useStore.setState((s) => ({ known: { ...s.known, [userId]: value } }));
    },
    useOf(userId: string | null | undefined): T | null {
      const known = useStore((s) => (userId ? s.known[userId] : undefined));
      useEffect(() => {
        if (userId && known === undefined) queue.ask(userId);
      }, [userId, known]);
      return known ?? null;
    },
  };
}
