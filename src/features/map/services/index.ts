import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/services/supabase/client';

import type { LandService } from './landService';
import { PhoneLandService } from './phoneLandService';
import { SupabaseLandService } from './supabaseLandService';

export * from './landService';

let cached: { key: string; service: LandService } | null = null;
/** The one place that chooses where land is kept: on the server for an account, on this phone for somebody looking around. */
export function landServiceFor(live: boolean, userId: string): LandService {
  const key = `${live}:${userId}`;
  if (cached?.key !== key) cached = { key, service: live && supabase ? new SupabaseLandService(supabase) : new PhoneLandService(AsyncStorage, userId) };
  return cached.service;
}
