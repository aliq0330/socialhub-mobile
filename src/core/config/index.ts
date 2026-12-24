export {
  appEnvRequest,
  assetBaseUrl,
  errorReportingDsn,
  isSupabaseConfigured,
  movementProviderRequest,
  gamesLiveProvider,
  hintsProvider,
  roomsUrl,
  supabaseConfig,
  supabaseUrlRequest,
  type SupabaseConfigStatus,
} from './env';
export { APP_ENVS, PRODUCTION_PROJECT_REF, projectRefOf, resolveAppEnv, validateEnvironment, type AppEnv, type EnvIssue, type EnvIssueCode } from './appEnv';
export { environmentIssues, releaseInfo, type ReleaseInfo, type ReleasePlatform } from './release';
export { ROUTES } from './routes';
