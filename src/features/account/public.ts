// Small, dependency-light surface other modules may import (no screens, no module wiring).
export { useAuthState, useCurrentUserId, useIsGuest } from './hooks/useAuth';
export { accountKeys } from './hooks/query';
export { useMyProfile, useProfileByUsername, useProfileStats, useUserSettings } from './hooks/useAccountData';
import { authController } from './services';
export { DEMO_USER_ID } from './services';
export { xhrUploadTransport } from './services/rnUploadTransport';
export {
  PUBLIC_PROFILE_EXTENSION,
  usePublicProfileSections,
  type PublicProfileSection,
  type PublicProfileSectionProps,
} from './publicProfileSections';
export { GameStatsVisibility } from './components/GameStatsVisibility';
export { GuestGate, SignInPrompt } from './components/GuestGate';
/** A job that still needs the session when somebody signs out (at most three seconds). Returns the way to take it back. */
export const beforeSignOut = (job: () => Promise<unknown>): (() => void) => authController.beforeSignOut(job);
