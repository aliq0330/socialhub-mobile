import { useEffect, useRef } from 'react';

/** Runs `act` once when `on` turns true, and may run it again only after it has been false. */
export function useOnce(on: boolean, act: () => void): void {
  const done = useRef(false);
  useEffect(() => {
    if (!on) done.current = false;
    else if (!done.current) {
      done.current = true;
      act();
    }
  });
}
