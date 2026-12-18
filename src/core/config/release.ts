import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { resolveAppEnv, validateEnvironment, type AppEnv, type EnvIssue } from './appEnv';
import { appEnvRequest, supabaseConfig, supabaseUrlRequest } from './env';

export type ReleasePlatform = 'ios' | 'android' | 'web';

export interface ReleaseInfo {
  env: AppEnv;
  envExplicit: boolean;
  /** Marketing version from app.json (`expo.version`). */
  version: string;
  /** Store build number (iOS `buildNumber`, Android `versionCode`), or null when the platform has none. */
  build: string | null;
  platform: ReleasePlatform;
}

const resolution = resolveAppEnv(appEnvRequest, __DEV__);

function buildNumber(): string | null {
  const config = Constants.expoConfig;
  if (Platform.OS === 'ios') return config?.ios?.buildNumber ?? null;
  if (Platform.OS === 'android') return config?.android?.versionCode != null ? String(config.android.versionCode) : null;
  return null;
}

export const releaseInfo: ReleaseInfo = {
  env: resolution.env,
  envExplicit: resolution.explicit,
  version: Constants.expoConfig?.version ?? '0.0.0',
  build: buildNumber(),
  platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
};

/** Problems with this build's settings for its environment (empty when all is well). Computed once. */
export const environmentIssues: readonly EnvIssue[] = validateEnvironment({ resolution, supabase: supabaseConfig, supabaseUrl: supabaseUrlRequest });
