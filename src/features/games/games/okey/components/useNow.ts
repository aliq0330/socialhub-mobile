import { useEffect, useState } from 'react';

/** The device clock in ms, re-read every `every` ms while `active` (the turn clock only ticks while a clock is running). */
export function useNow(active: boolean, every = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const h = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(h);
  }, [active, every]);
  return now;
}
