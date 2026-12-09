import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { supabaseConfig } from '@/core/config';

import { authStorage } from './secureStorage';

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env (see .env.example).',
    );
    this.name = 'SupabaseNotConfiguredError';
  }
}

/** `null` in demo mode. Prefer `getSupabase()` in code paths that require a backend. */
export const supabase: SupabaseClient | null = supabaseConfig.configured
  ? createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: {
        storage: authStorage,
        // PKCE: email links carry a one-time code that only this device can redeem.
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        // No URL-based sessions in a native app.
        detectSessionInUrl: false,
      },
      // Virtual-world movement is sent at ~12 Hz plus emotes and presence: the default of 10 events/s is too low.
      realtime: { params: { eventsPerSecond: 40 } },
    })
  : null;

export function getSupabase(): SupabaseClient {
  if (!supabase) throw new SupabaseNotConfiguredError();
  return supabase;
}
