import { notificationRoute } from './notificationView.ts';

/** Where a tap on a notification of the phone leads; `data` is what the server put into it (supabase/functions/server-jobs). Anything else opens the app only. */
export function tappedRoute(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const { type, params, conversationId } = data as Record<string, unknown>;
  if (typeof type !== 'string') return null;
  return notificationRoute({
    type: type as Parameters<typeof notificationRoute>[0]['type'],
    params: (typeof params === 'object' && params !== null && !Array.isArray(params) ? params : {}) as Record<string, unknown>,
    conversationId: typeof conversationId === 'string' && conversationId !== '' ? conversationId : null,
  });
}
