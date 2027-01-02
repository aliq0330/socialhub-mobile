import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatRelative, useT } from '@/core/i18n';
import { moduleRegistry } from '@/core/modules';
import { Badge, Button, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { AdminGate, StatGrid } from '../../components/AdminGate';
import { AdminTabs } from '../../components/AdminTabs';
import { useModerationLabels } from '../../components/labels';
import { staffRank } from '../../domain/policy';
import { useAdminDashboard, useRunSecurityScan } from '../../hooks/useAdmin';
import { STAFF_ROWS_EXTENSION, type StaffRow } from '../../public';
import type { StaffRole } from '../../types';

function Dashboard({ role }: { role: StaffRole }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAdminDashboard();
  const scan = useRunSecurityScan();
  const rows = moduleRegistry.getExtensions<StaffRow>(STAFF_ROWS_EXTENSION);
  const acts = staffRank(role) >= staffRank('moderator');
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const d = q.data;
  const openReports = d.reportsPending + d.reportsInReview + d.reportsEscalated;
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <AdminTabs on="home" />
      <StatGrid
        items={[
          { key: 'users', label: t('moderation.admin.home.users'), value: d.usersTotal, onPress: () => router.push(ROUTES.adminUsers) },
          { key: 'inside', label: t('moderation.admin.home.inside'), value: d.usersInside },
          { key: 'reports', label: t('moderation.admin.home.openReports'), value: openReports, onPress: () => router.push(ROUTES.adminReports) },
          { key: 'appeals', label: t('moderation.admin.home.pendingAppeals'), value: d.appealsPending, onPress: acts ? () => router.push(ROUTES.adminAppeals) : undefined },
        ]}
      />
      <ListGroup>
        <ListRow icon="people" title={t('moderation.admin.nav.users')} onPress={() => router.push(ROUTES.adminUsers)} />
        <ListRow icon="flag" title={t('moderation.admin.nav.reports')} subtitle={t('moderation.admin.home.openCount', { count: openReports })}
          trailing={openReports > 0 ? <Badge label={String(openReports)} tone="primary" /> : undefined} onPress={() => router.push(ROUTES.adminReports)} />
        {rows.filter((r) => staffRank(role) >= staffRank(r.min)).map(({ id, component: Row }) => <Row key={id} />)}
        {acts ? <ListRow icon="cube-outline" title={t('moderation.admin.nav.rooms')} subtitle={t('moderation.admin.home.openCount', { count: d.roomsActive })} onPress={() => router.push(ROUTES.adminRooms)} /> : null}
        {acts ? <ListRow icon="globe" title={t('moderation.admin.nav.communities')} onPress={() => router.push(ROUTES.adminCommunities)} /> : null}
        {acts ? <ListRow icon="mail" title={t('moderation.admin.nav.appeals')} subtitle={t('moderation.admin.home.waitingCount', { count: d.appealsPending })} onPress={() => router.push(ROUTES.adminAppeals)} /> : null}
        <ListRow icon="shield" title={t('moderation.admin.nav.staff')} onPress={() => router.push(ROUTES.adminStaff)} />
        {acts ? <ListRow icon="coin" title={t('moderation.admin.nav.economy')} onPress={() => router.push(ROUTES.adminEconomy)} /> : null}
        {acts ? <ListRow icon="chart" title={t('moderation.admin.nav.log')} onPress={() => router.push(role === 'admin' ? ROUTES.adminAudit : ROUTES.adminSecurity)} /> : null}
        {acts ? <ListRow icon="cube" title={t('moderation.titles.adminFeatures')} subtitle={t('moderation.admin.features.hint')} onPress={() => router.push(ROUTES.adminFeatures)} /> : null}
        {acts ? <ListRow icon="timer-outline" title={t('moderation.titles.adminMatch')} subtitle={t('moderation.admin.match.hint')} onPress={() => router.push(ROUTES.adminMatch)} /> : null}
        {role === 'admin' ? <ListRow icon="server-outline" title={t('moderation.titles.adminUsage')} subtitle={t('moderation.admin.usage.hint')} onPress={() => router.push(ROUTES.adminUsage)} /> : null}
        {role === 'admin' ? <ListRow icon="speedometer-outline" title={t('moderation.admin.nav.perf')} subtitle={t('moderation.admin.perf.hint')} onPress={() => router.push(ROUTES.adminPerf)} /> : null}
        {role === 'admin' ? <ListRow icon="speedometer-outline" title={t('moderation.titles.adminEngines')} subtitle={t('moderation.admin.engines.hint')} onPress={() => router.push(ROUTES.adminEngines)} /> : null}
        {role === 'admin' ? <ListRow icon="flask-outline" title={t('moderation.admin.nav.demo')} subtitle={t('moderation.admin.demo.hint')} onPress={() => router.push(ROUTES.adminDemo)} /> : null}
      </ListGroup>

      {d.securityHigh > 0 ? <Notice tone="warning" message={t('moderation.admin.highSecurity', { count: d.securityHigh })} /> : null}
      <Text variant="overline">{t('moderation.admin.home.more')}</Text>
      <StatGrid
        items={[
          { key: 'escalated', label: t('moderation.admin.stat.reportsEscalated'), value: d.reportsEscalated },
          { key: 'security', label: t('moderation.admin.stat.securityOpen'), value: d.securityOpen },
          { key: 'active', label: t('moderation.admin.stat.usersActive24h'), value: d.usersActive24h },
          { key: 'new', label: t('moderation.admin.stat.usersNew7d'), value: d.usersNew7d },
          { key: 'suspended', label: t('moderation.admin.stat.usersSuspended'), value: d.usersSuspended },
          { key: 'restricted', label: t('moderation.admin.stat.usersRestricted'), value: d.usersRestricted },
          { key: 'communities', label: t('moderation.admin.stat.communitiesActive'), value: d.communitiesActive },
          { key: 'events', label: t('moderation.admin.stat.eventsActive'), value: d.eventsActive },
          { key: 'actions', label: t('moderation.admin.stat.actions24h'), value: d.actions24h },
        ]}
      />
      {acts ? <Button label={t('moderation.admin.runScan')} icon="scan-outline" variant="secondary" loading={scan.isPending} onPress={() => scan.mutate()} /> : null}
      {scan.isSuccess ? <Notice tone="success" message={t('moderation.admin.scanDone', { count: scan.data })} /> : null}
      {scan.isError ? <Notice tone="error" message={scan.error.message} /> : null}
      <Text variant="caption" tone="muted">{`${t('moderation.admin.signedInAs', { role: labels.role(role) })} · ${t('moderation.admin.generatedAt', { when: formatRelative(d.generatedAt) })}`}</Text>
    </Screen>
  );
}

/** The staff panel's start: counts for the queues and the platform, and the way into every staff tool. */
export function AdminHomeScreen() {
  return <AdminGate min="support">{(role) => <Dashboard role={role} />}</AdminGate>;
}
