import { useState } from 'react';
import { View } from 'react-native';

import { formatDayLabel, useT } from '@/core/i18n';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { TextPrompt } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useAdminAppeals, useReviewAppeal } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { AdminAppeal } from '../../types';

function Appeals() {
  const t = useT();
  const labels = useModerationLabels();
  const [status, setStatus] = useState<'pending' | 'all'>('pending');
  const q = useAdminAppeals(status);
  const review = useReviewAppeal();
  const [deciding, setDeciding] = useState<{ appeal: AdminAppeal; approve: boolean } | null>(null);
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isPending ? <LoadingState layout="list" count={3} /> : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState icon="check" title={t('moderation.admin.appeals.empty')} />
      ) : q.data.map((a) => (
        <Card key={a.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={personLabel(a.user)} uri={a.user?.avatarUrl} userId={a.user?.id} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="bodyStrong" numberOfLines={1}>{personLabel(a.user)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{`${labels.restrictionName(a.restriction.kind)} · ${formatDayLabel(a.createdAt)}`}</Text>
            </View>
            {a.status !== 'pending' ? <Badge label={t(`moderation.appeal.status.${a.status}`)} tone={a.status === 'approved' ? 'live' : 'neutral'} /> : null}
          </View>
          <Text variant="body" selectable style={{ fontSize: 13, lineHeight: 19, marginTop: 6 }}>{a.body}</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4, marginBottom: 12 }}>{t('moderation.accountStatus.reason', { reason: a.restriction.reason })}</Text>
          {a.decision ? <Notice tone="info" title={t('moderation.admin.appeals.decision')} message={a.decision} /> : null}
          {a.status === 'pending' ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label={t('moderation.admin.appeals.reject')} flex height={44} variant="secondary" onPress={() => setDeciding({ appeal: a, approve: false })} />
              <Button label={t('moderation.admin.appeals.lift')} flex height={44} onPress={() => setDeciding({ appeal: a, approve: true })} />
            </View>
          ) : null}
        </Card>
      ))}
      <Button label={t(status === 'pending' ? 'moderation.admin.appeals.showAll' : 'moderation.admin.appeals.showPending')} variant="ghost" onPress={() => setStatus(status === 'pending' ? 'all' : 'pending')} />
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
