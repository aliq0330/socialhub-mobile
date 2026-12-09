import { useEffect, useState } from 'react';

import { accountServices } from '../services';
import { normalizeUsername, validateUsername } from '../validation';

export type UsernameCheck =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'available' }
  | { state: 'taken' }
  | { state: 'invalid'; message: string }
  | { state: 'error'; message: string };

/**
 * Debounced availability check. `ownUsername` counts as available (keeping your current name is fine).
 * Results for an older input are discarded, so a slow response cannot overwrite a newer one.
 */
export function useUsernameAvailability(candidate: string, ownUsername?: string | null, delayMs = 450): UsernameCheck {
  const [check, setCheck] = useState<UsernameCheck>({ state: 'idle' });

  useEffect(() => {
    const name = normalizeUsername(candidate);
    if (name.length === 0) {
      setCheck({ state: 'idle' });
      return undefined;
    }
    const problem = validateUsername(name);
    if (problem) {
      setCheck({ state: 'invalid', message: problem });
      return undefined;
    }
    if (ownUsername && name === ownUsername) {
      setCheck({ state: 'available' });
      return undefined;
    }
    let stale = false;
    setCheck({ state: 'checking' });
    const timer = setTimeout(() => {
      void accountServices.profiles.isUsernameAvailable(name).then((result) => {
        if (stale) return;
        if (!result.ok) setCheck({ state: 'error', message: result.error.message });
        else setCheck({ state: result.value ? 'available' : 'taken' });
      });
    }, delayMs);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [candidate, ownUsername, delayMs]);

  return check;
}
