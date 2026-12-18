import { useState } from 'react';
import { View } from 'react-native';

import { formatDateTime, formatRelative, useT } from '@/core/i18n';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Notice, Screen, Tabs, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { PersonLine, TextPrompt } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useAdminAppeals, useReviewAppeal } from '../../hooks/useAdmin';
import type { AdminAppeal } from '../../types';

function Appeals() {
  const t = useT();
  const labels = useModerationLabels();
  const [status, setStatus] = useState<'pending' | 'all'>('pending');
  const q = useAdminAppeals(status);
  const review = useReviewAppeal();
  const [deciding, setDeciding] = useState<{ appeal: AdminAppeal; approve: boolean } | null>(null);
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Tabs value={status} onChange={setStatus} options={[{ value: 'pending', label: t('moderation.admin.appeals.pending') }, { value: 'all', label: t('moderation.admin.appeals.all') }]} />
      {q.isPending ? <LoadingState layout="list" count={3} /> : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState icon="checkmark-done-outline" title={t('moderation.admin.appeals.empty')} />
      ) : q.data.map((a) => (
        <Card key={a.id}>
          <View style={{ gap: 8 }}>
            <PersonLine person={a.user} subtitle={formatRelative(a.createdAt)}
              trailing={<Badge label={t(`moderation.appeal.status.${a.status}`)} tone={a.status === 'pending' ? 'warning' : a.status === 'approved' ? 'live' : 'neutral'} />} />
            <Text variant="captionStrong">{`${labels.restriction(a.restriction.kind)} · ${a.restriction.endsAt ? formatDateTime(a.restriction.endsAt) : t('moderation.duration.permanent')}`}</Text>
            <Text variant="caption" tone="secondary">{t('moderation.accountStatus.reason', { reason: a.restriction.reason })}</Text>
            <Text variant="body" selectable>{a.body}</Text>
            {a.decision ? <Notice tone="info" title={t('moderation.admin.appeals.decision')} message={a.decision} /> : null}
            {a.status === 'pending' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label={t('moderation.admin.appeals.approve')} fullWidth compact onPress={() => setDeciding({ appeal: a, approve: true })} /></View>
                <View style={{ flex: 1 }}><Button label={t('moderation.admin.appeals.reject')} fullWidth compact variant="secondary" onPress={() => setDeciding({ appeal: a, approve: false })} /></View>
              </View>
            ) : null}
          </View>
        </Card>
      ))}
      <TextPrompt
        visible={deciding !== null}
        title={deciding?.approve ? t('moderation.admin.appeals.approveTitle') : t('moderation.admin.appeals.rejectTitle')}
        message={deciding?.approve ? t('moderation.admin.appeals.approveHint') : t('moderation.admin.appeals.rejectHint')}
        label={t('moderation.admin.appeals.decision')}
        confirmLabel={t('moderation.common.confirm')}
        min={3}
        max={1000}
        loading={review.isPending}
        error={review.isError ? review.error.message : null}
        onClose={() => { setDeciding(null); review.reset(); }}
        onConfirm={(decision) => deciding && review.mutate({ appealId: deciding.appeal.id, approve: deciding.approve, decision }, { onSuccess: () => setDeciding(null) })}
      />
    </Screen>
  );
}

/** Appeals against restrictions, oldest first. Approving lifts the restriction; nobody reviews an appeal against their own decision. */
export function AdminAppealsScreen() {
  return <AdminGate>{() => <Appeals />}</AdminGate>;
}
