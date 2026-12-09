import { withModuleGate, type FeatureModule } from '@/core/modules';

import { NotificationSettingsSection, AccountSettingsSection } from './components/SettingsSections';
import { ProfileSection } from './components/ProfileSection';
import { manifest } from './manifest';
import { AuthCallbackScreen as AuthCallbackScreenBase, AuthErrorScreen, AuthLoadingScreen } from './screens/AuthStatusScreens';
import { EditProfileScreen as EditProfileScreenBase } from './screens/EditProfileScreen';
import { ForgotPasswordScreen } from './screens/ForgotPasswordScreen';
import { LoginScreen } from './screens/LoginScreen';
import { PrivacySettingsScreen as PrivacySettingsScreenBase } from './screens/PrivacySettingsScreen';
import { PublicProfileScreen as PublicProfileScreenBase } from './screens/PublicProfileScreen';
import { ResetPasswordScreen } from './screens/ResetPasswordScreen';
import { SignUpScreen } from './screens/SignUpScreen';
import { VerifyEmailScreen } from './screens/VerifyEmailScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';

export const accountModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'account.profile', order: 0, component: ProfileSection }],
    settingsSections: [
      { id: 'account.settings', order: 0, component: AccountSettingsSection },
      { id: 'account.notifications', order: 5, component: NotificationSettingsSection },
    ],
  },
};

// Authentication screens are not module-gated: the module is locked and they must always work.
export { AuthErrorScreen, AuthLoadingScreen, ForgotPasswordScreen, LoginScreen, ResetPasswordScreen, SignUpScreen, VerifyEmailScreen, WelcomeScreen };
export const AuthCallbackScreen = AuthCallbackScreenBase;

export const EditProfileScreen = withModuleGate(manifest.id, EditProfileScreenBase);
export const PrivacySettingsScreen = withModuleGate(manifest.id, PrivacySettingsScreenBase);
export const PublicProfileScreen = withModuleGate(manifest.id, PublicProfileScreenBase);

// Public API for the app shell and other modules.
export { useAuthState } from './hooks/useAuth';
export { useAccountRuntime } from './hooks/useAccountRuntime';
export type { AuthStatus } from './authController';
export type { Profile } from './types';
export { useMyProfile } from './hooks/useAccountData';
export { useCurrentUserId } from './hooks/useAuth';
export { DEMO_USER_ID, accountServices } from './services';
export { xhrUploadTransport } from './services/rnUploadTransport';
export { PUBLIC_PROFILE_EXTENSION, usePublicProfileSections, type PublicProfileSection, type PublicProfileSectionProps } from './publicProfileSections';
