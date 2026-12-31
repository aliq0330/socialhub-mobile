import { useEffect } from 'react';
import { create } from 'zustand';

const useCount = create<{ n: number }>(() => ({ n: 0 }));

/** The handle of the voice chat goes out of sight while something of a match covers the whole screen (its settings). The conversation goes on. */
export function useVoiceAside(on: boolean): void {
  useEffect(() => {
    if (!on) return undefined;
    useCount.setState((s) => ({ n: s.n + 1 }));
    return () => useCount.setState((s) => ({ n: s.n - 1 }));
  }, [on]);
}

export const useStandsAside = (): boolean => useCount((s) => s.n > 0);
