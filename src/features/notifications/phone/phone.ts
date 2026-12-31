import Constants, { ExecutionEnvironment } from 'expo-constants';
import type * as Push from 'expo-notifications';
import { Platform } from 'react-native';

import { getActiveLanguage } from '@/core/i18n';
import { supabase } from '@/services/supabase/client';

/**
 * The phone's side of notifications for a closed app (docs/PUSH-NOTIFICATIONS.md). Only our own builds have it: Expo Go does not take them for another app,
 * and the web version has none. The module is loaded when it is needed, so neither of those two ever runs a line of it.
 */
export const phoneCanNotify = Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && supabase !== null;

let loaded: Promise<typeof Push> | null = null;
export const push = (): Promise<typeof Push> => (loaded ??= import('expo-notifications'));

export type PhonePermission = 'on' | 'ask' | 'blocked';

export async function permission(): Promise<PhonePermission> {
  const p = await (await push()).getPermissionsAsync();
  return p.granted ? 'on' : p.canAskAgain ? 'ask' : 'blocked';
}

export async function askPermission(): Promise<PhonePermission> {
  const N = await push();
  await channel(N);
  const p = await N.requestPermissionsAsync();
  return p.granted ? 'on' : p.canAskAgain ? 'ask' : 'blocked';
}

/** Android shows nothing without a channel; its name is the app's, so it needs no translation. */
async function channel(N: typeof Push): Promise<void> {
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: Constants.expoConfig?.name ?? 'default', importance: N.AndroidImportance.DEFAULT });
}

let registered: string | null = null;

/** Tells the server where this person's notifications go. The same phone belongs to whoever signed in last. */
export async function registerPhone(): Promise<void> {
  if (!phoneCanNotify || !supabase || (await permission()) !== 'on') return;
  const N = await push();
  await channel(N);
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  const { data: token } = await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  const db = supabase;
  const register = (language: string) => db.rpc('register_push_device', { push_token: token, device_platform: Platform.OS, device_language: language });
  let { error } = await register(getActiveLanguage());
  // a server from before the newer languages (20270313000000_more_languages.sql) refuses them: this phone is told in English meanwhile
  if (error?.message === 'invalid_input') ({ error } = await register('en'));
  if (error) throw new Error(error.message);
  registered = token;
}

/** Before signing out: this phone must not show the next person what is written to this one. */
export async function forgetPhone(): Promise<void> {
  if (!phoneCanNotify || !supabase) return;
  const token = registered ?? ((await permission()) === 'on' ? (await (await push()).getExpoPushTokenAsync()).data : null);
  if (token) await supabase.rpc('unregister_push_token', { push_token: token });
  registered = null;
  await (await push()).dismissAllNotificationsAsync();
}
