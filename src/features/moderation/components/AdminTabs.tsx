import { router } from 'expo-router';
import { ScrollView } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Chip } from '@/shared/components';

export type AdminTab = 'home' | 'users' | 'reports' | 'rooms' | 'log';

const TABS = [
  { id: 'home', route: ROUTES.admin },
  { id: 'users', route: ROUTES.adminUsers },
  { id: 'reports', route: ROUTES.adminReports },
  { id: 'rooms', route: ROUTES.adminRooms },
  { id: 'log', route: ROUTES.adminAudit },
] as const;

/** The panel's chip row. Going back always leads to the panel's start: the other tabs replace one another above it. */
export function AdminTabs({ on }: { on: AdminTab }) {
  const t = useT();
  const open = (tab: (typeof TABS)[number]) => {
    if (tab.id === on) return;
    if (on === 'home') router.push(tab.route);
    else if (tab.id === 'home') router.back();
    else router.replace(tab.route);
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ flexGrow: 0, marginHorizontal: -16 }}>
      {TABS.map((tab) => <Chip key={tab.id} label={t(`moderation.admin.tabs.${tab.id}`)} selected={tab.id === on} onPress={() => open(tab)} />)}
    </ScrollView>
  );
}
