import { useState } from 'react';
import { View } from 'react-native';

import { useT, type TKey } from '@/core/i18n';
import { Card, Chip, EmptyState, ErrorState, ListItem, LoadingState, Screen } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, byLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useAuditLog } from '../../hooks/useAdmin';

/** Action-name prefixes the server filters on (`left(action, n) = prefix`). */
const FILTERS: ReadonlyArray<{ prefix: string | null; label: TKey }> = [
  { prefix: null, label: 'moderation.admin.audit.filter.all' },
  { prefix: 'user_', label: 'moderation.admin.audit.filter.user' },
  { prefix: 'report_', label: 'moderation.admin.audit.filter.report' },
  { prefix: 'appeal_', label: 'moderation.admin.audit.filter.appeal' },
  { prefix: 'economy_', label: 'moderation.admin.audit.filter.economy' },
  { prefix: 'wallet_', label: 'moderation.admin.audit.filter.wallet' },
  { prefix: 'staff_', label: 'moderation.admin.audit.filter.staff' },
  { prefix: 'room_', label: 'moderation.admin.audit.filter.room' },
  { prefix: 'community_', label: 'moderation.admin.audit.filter.community' },
  { prefix: 'security_', label: 'moderation.admin.audit.filter.security' },
];

function Audit() {
  const t = useT();
  const labels = useModerationLabels();
  const [filter, setFilter] = useState<string | null>(null);
  const q = useAuditLog(filter);
  const rows = q.data?.pages.flat() ?? [];
  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} subtitle={t('moderation.admin.audit.subtitle')}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {FILTERS.map((f) => <Chip key={f.prefix ?? 'all'} label={t(f.label)} selected={filter === f.prefix} onPress={() => setFilter(f.prefix)} />)}
      </View>
      {q.isPending ? <LoadingState layout="list" count={5} /> : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="document-text-outline" title={t('moderation.admin.audit.empty')} />
      ) : (
        <Card padded={false}>
          {rows.map((l) => <ListItem key={l.id} title={labels.action(l.action)} subtitle={`${l.resourceKind}${l.resourceId ? ` ${l.resourceId.slice(0, 8)}` : ''} · ${byLine(l.actor, l.createdAt)}`} />)}
        </Card>
      )}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </Screen>
  );
}

/** The immutable log of every staff action and staff read of private data (admins only; the server refuses moderators). */
export function AdminAuditScreen() {
  return <AdminGate min="admin">{() => <Audit />}</AdminGate>;
}
