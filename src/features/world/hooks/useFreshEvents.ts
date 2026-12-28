import { useEffect, useRef } from 'react';

import type { WorldEngineEvent } from '../engine/worldEngine';

/** Each event of the room once. The list only keeps the last thirty, so the last one seen is looked for, not counted. */
export function useFreshEvents(events: readonly WorldEngineEvent[], onEvent: (event: WorldEngineEvent) => void): void {
  const seen = useRef<WorldEngineEvent | null>(null);
  const call = useRef(onEvent);
  call.current = onEvent;
  useEffect(() => {
    const fresh = events.slice(seen.current ? events.lastIndexOf(seen.current) + 1 : 0);
    seen.current = events.at(-1) ?? seen.current;
    for (const e of fresh) call.current(e);
  }, [events]);
}
