import { router } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { formatDayLabel, useT } from '@/core/i18n';
import { ActionMenu, Badge, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { AdminTabs } from '../../components/AdminTabs';
import { MoreButton } from '../../components/Bits';
import { statusTone, useModerationLabels } from '../../components/labels';
import { useAdminReports } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { ReportQueueFilter } from '../../types';

const FILTERS: readonly ReportQueueFilter[] = ['open', 'escalated', 'mine', 'unassigned', 'all'];

function Queue() {
  const t = useT();
  const labels = useModerationLabels();
  const [filter, setFilter] = useState<ReportQueueFilter>('open');
  const [choosing, setChoosing] = useState(false);
  const q = useAdminReports(filter);
  const rows = q.data?.pages.flat() ?? [];
  const filterName = (f: ReportQueueFilter) => (f === 'escalated' ? labels.status('escalated') : t(`moderation.admin.reports.${f}`));
  return (
    <Screen gap={12} refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <AdminTabs on="reports" />
      {q.isPending ? <LoadingState layout="list" count={5} /> : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="check" title={t('moderation.admin.reports.empty')} />
      ) : (
        <ListGroup>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              icon="flag"
              title={t('moderation.myReports.title', { kind: labels.reasonShort(r.reasonId) })}
              subtitle={[r.targetUser ? personLabel(r.targetUser) : null, labels.kind(r.targetKind), r.reportsOnTarget > 1 ? t('moderation.admin.reports.onTarget', { count: r.reportsOnTarget }) : null, formatDayLabel(r.createdAt)].filter(Boolean).join(' · ')}
              trailing={<Badge label={labels.status(r.status)} tone={statusTone(r.status)} />}
              chevron={false}
              onPress={() => router.push(ROUTES.adminReport(r.id))}
            />
          ))}
        </ListGroup>
      )}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
      <Button label={t('moderation.admin.users.filter', { name: filterName(filter) })} icon="sliders" variant="ghost" onPress={() => setChoosing(true)} />
      <ActionMenu
        visible={choosing}
        title={t('moderation.admin.users.filterTitle')}
        onClose={() => setChoosing(false)}
        actions={FILTERS.map((f) => ({ key: f, label: filterName(f), selected: f === filter, onPress: () => setFilter(f) }))}
      />
    </Screen>
  );
}

/** The report queue: open (pending, in review, escalated), escalated only, mine, unassigned, everything. Newest first. */
export function AdminReportsScreen() {
  return <AdminGate min="support">{() => <Queue />}</AdminGate>;
}
