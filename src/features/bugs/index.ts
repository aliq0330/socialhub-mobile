import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { STAFF_ROWS_EXTENSION, type StaffRow } from '@/features/moderation/public';

import { BugButtonRow, BugStaffRow } from './components/rows';
import { manifest } from './manifest';
import { AdminBugScreen as AdminBugBase } from './screens/AdminBugScreen';
import { AdminBugsScreen as AdminBugsBase } from './screens/AdminBugsScreen';

const staffRow: StaffRow = { id: 'bugs', min: 'moderator', component: withSectionGate(manifest.id, BugStaffRow) };

export const bugsModule: FeatureModule = {
  manifest,
  contributions: { settingsLinks: [{ id: 'bugs.button', order: 40, component: withSectionGate(manifest.id, BugButtonRow) }] },
  extensions: { [STAFF_ROWS_EXTENSION]: [staffRow] },
};

export const AdminBugsScreen = withModuleGate(manifest.id, AdminBugsBase);
export const AdminBugScreen = withModuleGate(manifest.id, AdminBugBase);
export { BugRuntime } from './BugRuntime';
