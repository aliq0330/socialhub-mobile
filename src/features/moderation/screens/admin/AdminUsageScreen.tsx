import { View } from 'react-native';

import { formatNumber, formatPercent, formatRelative, useT, useTDynamic } from '@/core/i18n';
import { Badge, Card, ErrorState, ListGroup, ListRow, LoadingState, Notice, ProgressBar, Screen, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { fillOf, FREE_PLAN, sizeOf } from '../../domain/plan';
import { usePlanUsage } from '../../hooks/useAdmin';

const size = (bytes: number) => {
  const { value, unit } = sizeOf(bytes);
  return `${formatNumber(value, { maximumFractionDigits: 1 })} ${unit}`;
};

function Usage() {
  const t = useT();
  const td = useTDynamic();
  const q = usePlanUsage();
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const u = q.data;
  const meters = [
    { key: 'database', title: t('moderation.admin.usage.database'), used: u.databaseBytes, limit: FREE_PLAN.databaseBytes, show: size },
    { key: 'storage', title: t('moderation.admin.usage.storage'), used: u.storageBytes, limit: FREE_PLAN.storageBytes, show: size },
    { key: 'people', title: t('moderation.admin.usage.people'), used: u.activeMonth, limit: FREE_PLAN.activeMonth, show: (n: number) => formatNumber(n) },
  ];
  const full = meters.some((m) => fillOf(m.used, m.limit) === 'full');
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {full ? <Notice tone="warning" message={t('moderation.admin.usage.fullText')} /> : null}
      {meters.map((m) => {
        const fill = fillOf(m.used, m.limit);
        return (
          <Card key={m.key}>
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="subheading" style={{ flex: 1 }}>{m.title}</Text>
                <Badge label={formatPercent(m.used / m.limit)} tone={fill === 'full' ? 'danger' : fill === 'watch' ? 'warning' : 'primary'} />
              </View>
              <ProgressBar value={m.used / m.limit} />
              <Text variant="caption" tone="secondary">{t('moderation.admin.usage.of', { used: m.show(m.used), limit: m.show(m.limit) })}</Text>
            </View>
          </Card>
        );
      })}
      <ListGroup title={t('moderation.admin.usage.files')}>
        {u.buckets.map((b) => <ListRow key={b.name} title={td(`moderation.admin.usage.buckets.${b.name.replace(/-/g, '_')}`, b.name)} subtitle={t('moderation.admin.usage.fileCount', { count: b.files })} value={size(b.bytes)} />)}
      </ListGroup>
      <ListGroup title={t('moderation.admin.usage.tables')}>
        {u.tables.map((x) => <ListRow key={x.name} title={x.name} value={size(x.bytes)} />)}
      </ListGroup>
      <Text variant="caption" tone="muted">
        {[t('moderation.admin.usage.phones', { count: u.phones }), u.filesCheckedAt ? t('moderation.admin.usage.checked', { when: formatRelative(u.filesCheckedAt) }) : t('moderation.admin.usage.notChecked'), t('moderation.admin.usage.traffic')].join('\n')}
      </Text>
    </Screen>
  );
}

/** How full the free plan is (`admin_usage`, docs/SERVER-JOBS.md). Sums only, admins only. */
export function AdminUsageScreen() {
  return <AdminGate min="admin">{() => <Usage />}</AdminGate>;
}
