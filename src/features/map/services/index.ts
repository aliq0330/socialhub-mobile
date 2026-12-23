import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/services/supabase/client';

import type { BuildingService, LandService } from './landService';
import { PhoneLandService } from './phoneLandService';
import { SupabaseBuildingService } from './supabaseBuildingService';
import { SupabaseLandService } from './supabaseLandService';

export * from './landService';
export { landFailure } from './supabaseLandService';

let cached: { key: string; service: LandService } | null = null;
/** The one place that chooses where land is kept: on the server for an account, on this phone for somebody looking around. */
export function landServiceFor(live: boolean, userId: string): LandService {
  const key = `${live}:${userId}`;
  if (cached?.key !== key) cached = { key, service: live && supabase ? new SupabaseLandService(supabase) : new PhoneLandService(AsyncStorage, userId) };
  return cached.service;
}
let tall: BuildingService | null = null;
/** Null for somebody without an account. */
export function buildingServiceFor(live: boolean): BuildingService | null {
  if (!live || !supabase) return null;
  tall ??= new SupabaseBuildingService(supabase);
  return tall;
}
