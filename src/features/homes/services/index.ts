import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/services/supabase/client';

import type { HomeService } from './homeService';
import { PhoneHomeService } from './phoneHomeService';
import { HomeSession } from './session';
import { SupabaseHomeService } from './supabaseHomeService';

export * from './homeService';
export { HomeSession, type SaveStatus, type SessionView } from './session';

let cached: { key: string; service: HomeService } | null = null;

/** The one place that chooses where homes are kept: on the server for an account, on this phone for somebody looking around. */
export function homeServiceFor(live: boolean, who: { id: string; name: string }): HomeService {
  const key = `${live}:${who.id}`;
  if (cached?.key !== key) cached = { key, service: live && supabase ? new SupabaseHomeService(supabase) : new PhoneHomeService(AsyncStorage, who) };
  return cached.service;
}
export const openSession = (service: HomeService, userId: string): HomeSession => new HomeSession(service, AsyncStorage, userId);
