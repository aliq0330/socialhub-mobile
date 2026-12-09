import { router } from 'expo-router';
import { useCallback } from 'react';

import { ROUTES } from '@/core/config';

import type { Result, RoomView } from '../engine';

/**
 * Runs a command that yields a room (quick join, create, join) and opens that
 * room on success. Resolves to an error message to show, or null on success.
 */
export function useEnterRoom(): (run: () => Promise<Result<RoomView>>) => Promise<string | null> {
  return useCallback(async (run) => {
    const result = await run();
    if (!result.ok) return result.error.message;
    router.push(ROUTES.venueRoom(result.value.id));
    return null;
  }, []);
}
