import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatDateTime, useT } from '@/core/i18n';
import { Badge, Card, EmptyState, ErrorState, LoadingState, Notice, Screen } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { PersonLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useStaffList } from '../../hooks/useAdmin';

function Staff() {
  const t = useT();
  const labels = useModerationLabels();
  const q = useStaffList();
  if (q.isPending) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Notice tone="info" message={t('moderation.admin.staff.hint')} />
      {q.data.length === 0 ? <EmptyState icon="id-card-outline" title={t('moderation.admin.staff.empty')} /> : (
        <Card padded={false}>
          {q.data.map((s) => (
            <PersonLine key={s.id} person={s} subtitle={t('moderation.admin.staff.since', { when: formatDateTime(s.since) })}
              trailing={<Badge label={labels.role(s.role)} tone={s.role === 'admin' ? 'primary' : 'info'} />} onPress={() => router.push(ROUTES.adminUser(s.id))} />
          ))}
        </Card>
      )}
    </Screen>
  );
}

/** Platform staff and their roles. Roles change on a person's page (admins only); the first admin is added by SQL (docs/PHASE-9-TRUST-SAFETY.md). */
export function AdminStaffScreen() {
  return <AdminGate>{() => <Staff />}</AdminGate>;
}
