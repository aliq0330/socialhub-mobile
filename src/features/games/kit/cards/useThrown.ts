import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs something later, and never after the screen is gone. */
export function useLater(): (f: () => void, ms: number) => void {
  const ids = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => { const all = ids.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);
  return useCallback((f, ms) => {
    const id = setTimeout(() => { ids.current.delete(id); f(); }, ms);
    ids.current.add(id);
  }, []);
}

/** The card I have just thrown, until the referee's answer has been played: it leaves my hand at once. */
export function useThrown(playable: boolean, send: (card: number) => Promise<boolean>, confirm: boolean): { thrown: number | null; raised: number | null; play: (card: number, thrown: boolean) => 'played' | 'raised' | null; clear: () => void } {
  const [thrown, setThrown] = useState<number | null>(null);
  const [raised, setRaised] = useState<number | null>(null);
  useEffect(() => { if (!playable) setRaised(null); }, [playable]);
  const clear = useCallback(() => setThrown(null), []);
  const play = (card: number, sure: boolean) => {
    if (!playable || thrown !== null) return null;
    if (confirm && !sure && raised !== card) { setRaised(card); return 'raised'; }
    setRaised(null);
    setThrown(card);
    void send(card).then((ok) => { if (!ok) setThrown(null); });
    return 'played';
  };
  return { thrown, raised, play, clear };
}
