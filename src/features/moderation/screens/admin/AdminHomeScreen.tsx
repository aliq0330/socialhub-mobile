import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatRelative, useT } from '@/core/i18n';
import { Badge, Button, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { AdminGate, StatGrid } from '../../components/AdminGate';
import { useModerationLabels } from '../../components/labels';
import { useAdminDashboard, useRunSecurityScan } from '../../hooks/useAdmin';
import type { StaffRole } from '../../types';

function Dashboard({ role }: { role: StaffRole }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAdminDashboard();
  const scan = useRunSecurityScan();
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const d = q.data;
  const openReports = d.reportsPending + d.reportsInReview + d.reportsEscalated;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} subtitle={t('moderation.admin.signedInAs', { role: labels.role(role) })}>
      <StatGrid
        items={[
          { key: 'pending', label: t('moderation.admin.stat.reportsPending'), value: d.reportsPending, onPress: () => router.push(ROUTES.adminReports) },
          { key: 'escalated', label: t('moderation.admin.stat.reportsEscalated'), value: d.reportsEscalated, onPress: () => router.push(ROUTES.adminReports) },
          { key: 'appeals', label: t('moderation.admin.stat.appealsPending'), value: d.appealsPending, onPress: () => router.push(ROUTES.adminAppeals) },
          { key: 'security', label: t('moderation.admin.stat.securityOpen'), value: d.securityOpen, onPress: () => router.push(ROUTES.adminSecurity) },
          { key: 'users', label: t('moderation.admin.stat.usersTotal'), value: d.usersTotal, onPress: () => router.push(ROUTES.adminUsers) },
          { key: 'active', label: t('moderation.admin.stat.usersActive24h'), value: d.usersActive24h },
          { key: 'new', label: t('moderation.admin.stat.usersNew7d'), value: d.usersNew7d },
          { key: 'suspended', label: t('moderation.admin.stat.usersSuspended'), value: d.usersSuspended },
          { key: 'restricted', label: t('moderation.admin.stat.usersRestricted'), value: d.usersRestricted },
          { key: 'rooms', label: t('moderation.admin.stat.roomsActive'), value: d.roomsActive, onPress: () => router.push(ROUTES.adminRooms) },
          { key: 'communities', label: t('moderation.admin.stat.communitiesActive'), value: d.communitiesActive, onPress: () => router.push(ROUTES.adminCommunities) },
          { key: 'events', label: t('moderation.admin.stat.eventsActive'), value: d.eventsActive },
          { key: 'actions', label: t('moderation.admin.stat.actions24h'), value: d.actions24h },
        ]}
      />
      {d.securityHigh > 0 ? <Notice tone="warning" message={t('moderation.admin.highSecurity', { count: d.securityHigh })} /> : null}
      <ListGroup title={t('moderation.admin.sections')}>
        <ListRow icon="flag-outline" title={t('moderation.admin.nav.reports')} trailing={openReports > 0 ? <Badge label={String(openReports)} tone="warning" /> : undefined} onPress={() => router.push(ROUTES.adminReports)} />
        <ListRow icon="chatbox-ellipses-outline" title={t('moderation.admin.nav.appeals')} trailing={d.appealsPending > 0 ? <Badge label={String(d.appealsPending)} tone="info" /> : undefined} onPress={() => router.push(ROUTES.adminAppeals)} />
        <ListRow icon="people-outline" title={t('moderation.admin.nav.users')} onPress={() => router.push(ROUTES.adminUsers)} />
        <ListRow icon="warning-outline" title={t('moderation.admin.nav.security')} onPress={() => router.push(ROUTES.adminSecurity)} />
        <ListRow icon="cube-outline" title={t('moderation.admin.nav.rooms')} onPress={() => router.push(ROUTES.adminRooms)} />
        <ListRow icon="people-circle-outline" title={t('moderation.admin.nav.communities')} onPress={() => router.push(ROUTES.adminCommunities)} />
        <ListRow icon="wallet-outline" title={t('moderation.admin.nav.economy')} onPress={() => router.push(ROUTES.adminEconomy)} />
        {role === 'admin' ? <ListRow icon="document-text-outline" title={t('moderation.admin.nav.audit')} onPress={() => router.push(ROUTES.adminAudit)} /> : null}
        <ListRow icon="id-card-outline" title={t('moderation.admin.nav.staff')} onPress={() => router.push(ROUTES.adminStaff)} />
      </ListGroup>
      <View style={{ gap: 8 }}>
        <Button label={t('moderation.admin.runScan')} icon="scan-outline" variant="secondary" loading={scan.isPending} onPress={() => scan.mutate()} />
        {scan.isSuccess ? <Notice tone="success" message={t('moderation.admin.scanDone', { count: scan.data })} /> : null}
        {scan.isError ? <Notice tone="error" message={scan.error.message} /> : null}
        <Text variant="caption" tone="muted">{t('moderation.admin.generatedAt', { when: formatRelative(d.generatedAt) })}</Text>
      </View>
    </Screen>
  );
}

/** The staff panel's start: counts for the queues and the platform, and the way into every staff tool. */
export function AdminHomeScreen() {
  return <AdminGate>{(role) => <Dashboard role={role} />}</AdminGate>;
}
