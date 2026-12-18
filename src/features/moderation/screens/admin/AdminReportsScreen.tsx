import { router } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { formatRelative, useT } from '@/core/i18n';
import { Badge, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, Tabs } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton } from '../../components/Bits';
import { statusTone, useModerationLabels } from '../../components/labels';
import { useAdminReports } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { ReportQueueFilter } from '../../types';

function Queue() {
  const t = useT();
  const labels = useModerationLabels();
  const [filter, setFilter] = useState<ReportQueueFilter>('open');
  const q = useAdminReports(filter);
  const rows = q.data?.pages.flat() ?? [];
  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <Tabs
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'open', label: t('moderation.admin.reports.open') },
          { value: 'escalated', label: labels.status('escalated') },
          { value: 'mine', label: t('moderation.admin.reports.mine') },
          { value: 'unassigned', label: t('moderation.admin.reports.unassigned') },
          { value: 'all', label: t('moderation.admin.reports.all') },
        ]}
      />
      {q.isPending ? <LoadingState layout="list" count={5} /> : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="checkmark-done-outline" title={t('moderation.admin.reports.empty')} />
      ) : (
        <Card padded={false}>
          {rows.map((r) => (
            <ListItem
              key={r.id}
              title={`${labels.kind(r.targetKind)} · ${labels.reason(r.reasonId)}`}
              subtitle={[
                r.targetUser ? personLabel(r.targetUser) : null,
                r.reportsOnTarget > 1 ? t('moderation.admin.reports.onTarget', { count: r.reportsOnTarget }) : null,
                t('moderation.admin.reports.priority', { value: r.priority }),
                formatRelative(r.createdAt),
              ].filter(Boolean).join(' · ')}
              trailing={<Badge label={labels.status(r.status)} tone={statusTone(r.status)} />}
              onPress={() => router.push(ROUTES.adminReport(r.id))}
            />
          ))}
        </Card>
      )}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </Screen>
  );
}

/** The report queue: open (pending, in review, escalated), escalated only, mine, unassigned, everything. Newest first. */
export function AdminReportsScreen() {
  return <AdminGate>{() => <Queue />}</AdminGate>;
}
