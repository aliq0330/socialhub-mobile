import { withModuleGate, type FeatureModule } from '@/core/modules';

import { FirstSteps } from './components/FirstSteps';
import { AccountSettingsSection, NotificationSettingsSection, PrivacySettingsRow, SignOutSection } from './components/SettingsSections';
import { ProfileLinksSection, ProfileSection } from './components/ProfileSection';
import { manifest } from './manifest';
import { AuthCallbackScreen as AuthCallbackScreenBase, AuthErrorScreen, AuthLoadingScreen } from './screens/AuthStatusScreens';
import { DeleteAccountScreen as DeleteAccountScreenBase } from './screens/DeleteAccountScreen';
import { EditProfileScreen as EditProfileScreenBase } from './screens/EditProfileScreen';
import { ForgotPasswordScreen } from './screens/ForgotPasswordScreen';
import { LoginScreen } from './screens/LoginScreen';
import { PrivacySettingsScreen as PrivacySettingsScreenBase } from './screens/PrivacySettingsScreen';
import { PrivacyTextScreen } from './screens/PrivacyTextScreen';
import { PublicProfileScreen as PublicProfileScreenBase } from './screens/PublicProfileScreen';
import { ResetPasswordScreen } from './screens/ResetPasswordScreen';
import { SignUpScreen } from './screens/SignUpScreen';
import { TermsScreen } from './screens/TermsScreen';
import { VerifyEmailScreen } from './screens/VerifyEmailScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';

export const accountModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [
      { id: 'account.profile', order: 0, component: ProfileSection },
      { id: 'account.links', order: 20, component: ProfileLinksSection },
    ],
    homeSections: [{ id: 'account.first-steps', order: 1, component: FirstSteps }],
    settingsHeader: [{ id: 'account.settings', order: 0, component: AccountSettingsSection }],
    settingsSections: [{ id: 'account.notifications', order: 5, component: NotificationSettingsSection }],
    settingsLinks: [{ id: 'account.privacy', order: 10, component: PrivacySettingsRow }],
    settingsFooter: [{ id: 'account.signOut', order: 0, component: SignOutSection }],
  },
};

// Authentication screens are not module-gated: the module is locked and they must always work.
export { PrivacyTextScreen, TermsScreen, AuthErrorScreen, AuthLoadingScreen, ForgotPasswordScreen, LoginScreen, ResetPasswordScreen, SignUpScreen, VerifyEmailScreen, WelcomeScreen };
export const AuthCallbackScreen = AuthCallbackScreenBase;

export const EditProfileScreen = withModuleGate(manifest.id, EditProfileScreenBase);
export const PrivacySettingsScreen = withModuleGate(manifest.id, PrivacySettingsScreenBase);
export const DeleteAccountScreen = withModuleGate(manifest.id, DeleteAccountScreenBase);
export const PublicProfileScreen = withModuleGate(manifest.id, PublicProfileScreenBase);

// Public API for the app shell and other modules.
export { useAccountRuntime } from './hooks/useAccountRuntime';
export type { AuthStatus } from './authController';
export type { Profile } from './types';
export * from './public';
