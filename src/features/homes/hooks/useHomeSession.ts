import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useWorldContext } from '@/features/world';

import { homeServiceFor, openSession, type HomeService, type HomeSession, type SessionView } from '../services';
import { useVisitStore } from '../visit/visitStore';

let cached: { service: HomeService; session: HomeSession } | null = null;

/** One open home for the hub and the editor: what one changes the other shows, and undo survives going back and forth. */
function sessionFor(service: HomeService, userId: string): HomeSession {
  if (cached?.service !== service) {
    void cached?.session.close();
    const session = openSession(service, userId);
    session.onSaved = () => {
      // visitors see the new plan at once
      const v = useVisitStore.getState();
      if (v.info?.ownerId !== userId) return;
      v.engine?.announceHome({ what: 'plan' });
      v.hint('plan');
    };
    cached = { service, session };
  }
  return cached.session;
}

export interface MyHome {
  service: HomeService;
  session: HomeSession;
  view: SessionView;
  /** False until the server or the phone answered. */
  ready: boolean;
  error: string | null;
  reload(): void;
}

export function useHomeSession(): MyHome {
  const { live, me } = useWorldContext();
  const service = homeServiceFor(live, { id: me.userId, name: me.displayName });
  const session = useMemo(() => sessionFor(service, me.userId), [service, me.userId]);
  const view = useSyncExternalStore(session.subscribe, session.get);
  const [asked, setAsked] = useState<{ session: HomeSession; error: string | null } | null>(null);
  const reload = useCallback(() => {
    // work that is not saved yet is never read over
    if (session.get().history && session.get().status !== 'saved') return setAsked({ session, error: null });
    void session.open().then((r) => setAsked({ session, error: r.ok ? null : r.message }));
  }, [session]);
  useEffect(reload, [reload]);
  useEffect(() => {
    // into the background: nothing may be left behind
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && session.get().status !== 'conflict') void session.save();
    });
    return () => sub.remove();
  }, [session]);
  const answered = asked?.session === session;
  return { service, session, view, ready: answered || !!view.history, error: answered && !view.history ? asked.error : null, reload };
}
