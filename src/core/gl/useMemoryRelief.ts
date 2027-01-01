import { useEffect, useState, useSyncExternalStore } from 'react';

import { reportError } from '../diagnostics/errorReporter';
import { scriptMemory } from '../diagnostics/scriptMemory';

import { reliefOf, type Relief } from './memoryRelief';
import { memoryWarnings, onMemoryWarning } from './shortMemory';

/** What the match on the screen has to give up by now (`memoryRelief.ts`). It never takes it back: the next match begins whole again. Each step is reported, so that the staff sees which one helped. */
export function useMemoryRelief(area: string): Relief {
  const [from] = useState(memoryWarnings);
  const [begun] = useState(Date.now);
  const warnings = useSyncExternalStore(onMemoryWarning, memoryWarnings, memoryWarnings) - from;
  const relief = reliefOf(warnings);
  useEffect(() => {
    if (relief === 0) return;
    const error = new Error(`Memory short: step ${relief}`); // i18n-ignore: a technical report, never shown
    error.name = 'MemoryShort'; // i18n-ignore: technical name
    reportError(error, { source: 'memory', tags: { area, step: String(relief), after: String(Math.round((Date.now() - begun) / 1000)), before: String(from), ...scriptMemory() } });
  }, [relief, area, begun, from]);
  return relief;
}
