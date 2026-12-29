import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { reportError } from '@/core/diagnostics';
import { beforeSignOut, useCurrentUserId } from '@/features/account/public';

import { tappedRoute } from '../domain/tapped';
import { forgetPhone, phoneCanNotify, push, registerPhone } from './phone';

/** Keeps this phone registered for the signed-in person, opens the right page when a notification is tapped, and stays silent while the app is open (the banner speaks then). */
export function PhoneRuntime() {
  const userId = useCurrentUserId();
  const router = useRouter();

  useEffect(() => {
    if (!phoneCanNotify || !userId) return undefined;
    const problem = (e: unknown) => reportError(e, { source: 'push' });
    let off: (() => void)[] = [];
    let live = true;
    const open = (data: unknown) => {
      const route = tappedRoute(data);
      if (route) router.push(route as Href);
    };
    void push().then((N) => {
      if (!live) return;
      N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }) });
      const tap = N.addNotificationResponseReceivedListener((r) => {
        N.clearLastNotificationResponse();
        open(r.notification.request.content.data);
      });
      const token = N.addPushTokenListener(() => void registerPhone().catch(problem));
      off.push(() => tap.remove(), () => token.remove());
      // the tap that started the app
      const first = N.getLastNotificationResponse();
      if (first) {
        N.clearLastNotificationResponse();
        open(first.notification.request.content.data);
      }
    }).catch(problem);
    void registerPhone().catch(problem);
    // the permission may have been given in the phone's settings
    const state = AppState.addEventListener('change', (s) => {
      if (s === 'active') void registerPhone().catch(problem);
    });
    off.push(() => state.remove(), beforeSignOut(forgetPhone));
    return () => {
      live = false;
      off.forEach((f) => f());
      off = [];
    };
  }, [userId, router]);

  return null;
}
