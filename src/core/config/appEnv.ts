/**
 * Which environment this build belongs to, and a start-up check that its settings fit that environment.
 *
 * Set with the public variable `EXPO_PUBLIC_APP_ENV` (`development`, `staging` or `production`) in the EAS environment of the build
 * (docs/ENVIRONMENT_SETUP.md). Not set: a development server (`__DEV__`) is `development`, anything else is `production`, because
 * every published build so far talks to the production project.
 *
 * The check never blocks the app (the same "fail open" rule as the app gate): problems go to the console in development and to the
 * error seam in other builds, and Settings > About shows them. Pure: relative imports only, so `node --test` can load it.
 */
import type { SupabaseConfigStatus } from './env.ts';

export type AppEnv = 'development' | 'staging' | 'production';
export const APP_ENVS: readonly AppEnv[] = ['development', 'staging', 'production'];

/** The production Supabase project (a public fact: it is in every published bundle). */
export const PRODUCTION_PROJECT_REF = 'utidpxgtiqmxdxtbkojc';

export interface EnvResolution {
  env: AppEnv;
  /** False when the variable was missing or misspelled and the environment was inferred. */
  explicit: boolean;
}

export function resolveAppEnv(raw: string, isDev: boolean): EnvResolution {
  const value = raw.trim().toLowerCase();
  if ((APP_ENVS as readonly string[]).includes(value)) return { env: value as AppEnv, explicit: true };
  return { env: isDev ? 'development' : 'production', explicit: false };
}

export type EnvIssueCode =
  | 'secret_key'
  | 'backend_missing'
  | 'backend_invalid_url'
  | 'insecure_url'
  | 'local_backend'
  | 'env_unset'
  | 'staging_uses_production'
  | 'production_other_project';

export interface EnvIssue {
  code: EnvIssueCode;
  severity: 'error' | 'warning';
}

/** The project ref of a `https://<ref>.supabase.co` URL, or null for any other address. */
export function projectRefOf(url: string): string | null {
  const m = /^https:\/\/([a-z0-9]{20})\.supabase\.(co|in)\/?$/i.exec(url.trim());
  return m ? m[1]!.toLowerCase() : null;
}

function isLocalHost(url: string): boolean {
  return /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/i.test(url.trim());
}

export function validateEnvironment(input: { resolution: EnvResolution; supabase: SupabaseConfigStatus; supabaseUrl: string }): EnvIssue[] {
  const { resolution, supabase, supabaseUrl } = input;
  const env = resolution.env;
  const issues: EnvIssue[] = [];
  if (!supabase.configured && supabase.reason === 'secret-key-rejected') issues.push({ code: 'secret_key', severity: 'error' });
  if (!resolution.explicit && env !== 'development') issues.push({ code: 'env_unset', severity: 'warning' });
  if (!supabase.configured && supabase.reason === 'missing') {
    issues.push({ code: 'backend_missing', severity: env === 'development' ? 'warning' : 'error' });
  }
  if (!supabase.configured && supabase.reason === 'invalid-url') issues.push({ code: 'backend_invalid_url', severity: 'error' });
  if (supabaseUrl) {
    if (env !== 'development' && /^http:\/\//i.test(supabaseUrl)) issues.push({ code: 'insecure_url', severity: 'error' });
    if (env !== 'development' && isLocalHost(supabaseUrl)) issues.push({ code: 'local_backend', severity: 'error' });
    const ref = projectRefOf(supabaseUrl);
    if (env === 'staging' && ref === PRODUCTION_PROJECT_REF) issues.push({ code: 'staging_uses_production', severity: 'warning' });
    if (env === 'production' && ref !== null && ref !== PRODUCTION_PROJECT_REF) issues.push({ code: 'production_other_project', severity: 'warning' });
  }
  return issues;
}
