import * as Linking from 'expo-linking';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

import { AuthController } from '../authController';
import type { Profile } from '../types';

import type { AuthService } from './authService';
import { MockAuthService } from './mock/mockAuthService';
import { MockProfileService } from './mock/mockProfileService';
import { MockPrivacySettingsService, MockUserSettingsService } from './mock/mockSettingsServices';
import { MockStorageService } from './mock/mockStorageService';
import type { PrivacySettingsService } from './privacySettingsService';
import type { ProfileService } from './profileService';
import { xhrUploadTransport } from './rnUploadTransport';
import { SupabaseAuthService } from './supabase/supabaseAuthService';
import { SupabasePrivacySettingsService } from './supabase/supabasePrivacySettingsService';
import { SupabaseProfileService } from './supabase/supabaseProfileService';
import { SupabaseStorageService } from './supabase/supabaseStorageService';
import { SupabaseUserSettingsService } from './supabase/supabaseUserSettingsService';
import type { StorageService } from './storageService';
import type { UserSettingsService } from './userSettingsService';

/** Identity used by the explicit, labelled demo mode (only when Supabase is not configured). */
export const DEMO_USER_ID = 'demo-user';

const demoProfile: Profile = {
  id: DEMO_USER_ID,
  username: 'alexr',
  displayName: 'Alex Rivera',
  bio: 'Game nights, late-night voice rooms and good company.',
  avatarUrl: null,
  coverUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export interface AccountServices {
  auth: AuthService;
  profiles: ProfileService;
  userSettings: UserSettingsService;
  privacySettings: PrivacySettingsService;
  storage: StorageService;
}

/**
 * The ONE place that decides between the real backend and the demo mock. Everything else
 * depends on the interfaces, so a screen cannot tell which one it is talking to.
 */
function createServices(): AccountServices {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) {
    return {
      auth: new SupabaseAuthService(supabase, { redirectTo: () => Linking.createURL('auth-callback') }),
      profiles: new SupabaseProfileService(supabase),
      userSettings: new SupabaseUserSettingsService(supabase),
      privacySettings: new SupabasePrivacySettingsService(supabase),
      storage: new SupabaseStorageService({
        client: supabase,
        supabaseUrl: supabaseConfig.url,
        anonKey: supabaseConfig.anonKey,
        transport: xhrUploadTransport,
      }),
    };
  }
  return {
    auth: new MockAuthService(),
    profiles: new MockProfileService([demoProfile]),
    userSettings: new MockUserSettingsService(),
    privacySettings: new MockPrivacySettingsService(),
    storage: new MockStorageService(),
  };
}

export const accountServices: AccountServices = createServices();

/** App-lifetime singleton: owns the one auth subscription. */
export const authController = new AuthController(accountServices.auth);
