import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { ProfileSafetySection } from './components/ProfileSafetySection';
import { RestrictionBanner } from './components/RestrictionBanner';
import { AdminPanelRow, SafetySettingsRow } from './components/SafetySettingsSection';
import { manifest } from './manifest';
import { AccountStatusScreen as AccountStatusScreenBase } from './screens/AccountStatusScreen';
import { SafetyScreen as SafetyScreenBase } from './screens/SafetyScreen';
import { MutedPeopleScreen as MutedPeopleScreenBase } from './screens/MutedPeopleScreen';
import { MyReportsScreen as MyReportsScreenBase } from './screens/MyReportsScreen';
import { AdminAppealsScreen as AdminAppealsBase } from './screens/admin/AdminAppealsScreen';
import { AdminAuditScreen as AdminAuditBase, AdminSecurityScreen as AdminSecurityBase } from './screens/admin/AdminLogScreen';
import { AdminCommunityScreen as AdminCommunityBase } from './screens/admin/AdminCommunitiesScreen';
import { AdminCommunitiesScreen as AdminCommunitiesBase, AdminRoomsScreen as AdminRoomsBase } from './screens/admin/AdminListScreen';
import { AdminDemoScreen as AdminDemoBase } from './screens/admin/AdminDemoScreen';
import { AdminEconomyScreen as AdminEconomyBase } from './screens/admin/AdminEconomyScreen';
import { AdminFeaturesScreen as AdminFeaturesBase, AdminGamesScreen as AdminGamesBase } from './screens/admin/AdminFeaturesScreen';
import { AdminMatchScreen as AdminMatchBase } from './screens/admin/AdminMatchScreen';
import { AdminUsageScreen as AdminUsageBase } from './screens/admin/AdminUsageScreen';
import { AdminEngineScreen as AdminEngineBase, AdminEnginesScreen as AdminEnginesBase } from './screens/admin/AdminEnginesScreen';
import { AdminPerfScreen as AdminPerfBase } from './screens/admin/AdminPerfScreen';
import { AdminHomeScreen as AdminHomeBase } from './screens/admin/AdminHomeScreen';
import { AdminReportScreen as AdminReportBase } from './screens/admin/AdminReportScreen';
import { AdminReportsScreen as AdminReportsBase } from './screens/admin/AdminReportsScreen';
import { AdminRoomScreen as AdminRoomBase } from './screens/admin/AdminRoomsScreen';
import { AdminStaffScreen as AdminStaffBase } from './screens/admin/AdminStaffScreen';
import { AdminUserScreen as AdminUserBase } from './screens/admin/AdminUserScreen';
import { AdminUsersScreen as AdminUsersBase } from './screens/admin/AdminUsersScreen';

const publicProfileSection: PublicProfileSection = { id: 'moderation.safety', order: 20, area: 'menu', component: withSectionGate(manifest.id, ProfileSafetySection) };

export const moderationModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'moderation.restriction', order: 0, component: withSectionGate(manifest.id, RestrictionBanner) }],
    settingsHeader: [{ id: 'moderation.restriction', order: 10, component: withSectionGate(manifest.id, RestrictionBanner) }],
    settingsLinks: [{ id: 'moderation.safety', order: 20, component: withSectionGate(manifest.id, SafetySettingsRow) }],
    settingsStaff: [{ id: 'moderation.admin', order: 10, component: withSectionGate(manifest.id, AdminPanelRow) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection] },
};

export const SafetyScreen = withModuleGate(manifest.id, SafetyScreenBase);
export const MyReportsScreen = withModuleGate(manifest.id, MyReportsScreenBase);
export const MutedPeopleScreen = withModuleGate(manifest.id, MutedPeopleScreenBase);
export const AccountStatusScreen = withModuleGate(manifest.id, AccountStatusScreenBase);
export const AdminHomeScreen = withModuleGate(manifest.id, AdminHomeBase);
export const AdminUsersScreen = withModuleGate(manifest.id, AdminUsersBase);
export const AdminUserScreen = withModuleGate(manifest.id, AdminUserBase);
export const AdminReportsScreen = withModuleGate(manifest.id, AdminReportsBase);
export const AdminReportScreen = withModuleGate(manifest.id, AdminReportBase);
export const AdminAppealsScreen = withModuleGate(manifest.id, AdminAppealsBase);
export const AdminSecurityScreen = withModuleGate(manifest.id, AdminSecurityBase);
export const AdminAuditScreen = withModuleGate(manifest.id, AdminAuditBase);
export const AdminRoomsScreen = withModuleGate(manifest.id, AdminRoomsBase);
export const AdminRoomScreen = withModuleGate(manifest.id, AdminRoomBase);
export const AdminCommunitiesScreen = withModuleGate(manifest.id, AdminCommunitiesBase);
export const AdminCommunityScreen = withModuleGate(manifest.id, AdminCommunityBase);
export const AdminEconomyScreen = withModuleGate(manifest.id, AdminEconomyBase);
export const AdminFeaturesScreen = withModuleGate(manifest.id, AdminFeaturesBase);
export const AdminGamesScreen = withModuleGate(manifest.id, AdminGamesBase);
export const AdminMatchScreen = withModuleGate(manifest.id, AdminMatchBase);
export const AdminUsageScreen = withModuleGate(manifest.id, AdminUsageBase);
export const AdminEngineScreen = withModuleGate(manifest.id, AdminEngineBase);
export const AdminEnginesScreen = withModuleGate(manifest.id, AdminEnginesBase);
export const AdminPerfScreen = withModuleGate(manifest.id, AdminPerfBase);
export const AdminDemoScreen = withModuleGate(manifest.id, AdminDemoBase);
export const AdminStaffScreen = withModuleGate(manifest.id, AdminStaffBase);

export { AdminGate } from './components/AdminGate';
// For other modules: the one report form and button, and the person's own standing.
export { ReportButton, ReportSheet, type ReportSheetProps } from './components/ReportSheet';
export { useAccountStatus, useModerationUser, useStaffRole } from './hooks/useModeration';
export type { ModerationService } from './services/moderationService';
export type { AccountStatus, ReportTargetKind, Restriction, RestrictionKind, StaffRole } from './types';
