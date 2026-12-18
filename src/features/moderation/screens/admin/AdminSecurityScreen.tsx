import { useState } from 'react';
import { View } from 'react-native';

import { formatRelative, useT } from '@/core/i18n';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Notice, Screen, Tabs, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, TextPrompt } from '../../components/Bits';
import { severityTone, useModerationLabels } from '../../components/labels';
import { useSecurityEvents, useUpdateSecurityEvent } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { SecurityEvent } from '../../types';

function Events() {
  const t = useT();
  const labels = useModerationLabels();
  const [status, setStatus] = useState<'open' | 'all'>('open');
  const q = useSecurityEvents(status);
  const update = useUpdateSecurityEvent();
  const [closing, setClosing] = useState<{ event: SecurityEvent; to: 'resolved' | 'dismissed' } | null>(null);
  const rows = q.data?.pages.flat() ?? [];
  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <Tabs value={status} onChange={setStatus} options={[{ value: 'open', label: t('moderation.admin.security.open') }, { value: 'all', label: t('moderation.admin.security.all') }]} />
      {update.isError && !closing ? <Notice tone="error" message={update.error.message} /> : null}
      {q.isPending ? <LoadingState layout="list" count={4} /> : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="shield-checkmark-outline" title={t('moderation.admin.security.empty')} />
      ) : rows.map((e) => (
        <Card key={e.id}>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Badge label={labels.severity(e.severity)} tone={severityTone(e.severity)} />
              <Badge label={t(`moderation.admin.security.status.${e.status}`)} />
              <Text variant="captionStrong" style={{ flexShrink: 1 }}>{labels.securityKind(e.kind)}</Text>
            </View>
            <Text variant="caption" tone="secondary">{[e.user ? personLabel(e.user) : null, e.resourceKind, formatRelative(e.createdAt)].filter(Boolean).join(' · ')}</Text>
            {Object.keys(e.detail).length > 0 ? <Text variant="caption" tone="muted" selectable numberOfLines={4}>{JSON.stringify(e.detail)}</Text> : null}
            {e.resolution ? <Text variant="caption">{t('moderation.admin.security.resolution', { text: e.resolution })}</Text> : null}
            {e.status === 'open' || e.status === 'investigating' ? (
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {e.status === 'open' ? <Button compact variant="secondary" label={t('moderation.admin.security.investigate')} onPress={() => update.mutate({ id: e.id, status: 'investigating', resolution: null })} /> : null}
                <Button compact label={t('moderation.admin.security.resolve')} onPress={() => setClosing({ event: e, to: 'resolved' })} />
                <Button compact variant="ghost" label={t('moderation.admin.security.dismiss')} onPress={() => setClosing({ event: e, to: 'dismissed' })} />
              </View>
            ) : null}
          </View>
        </Card>
      ))}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
      <TextPrompt
        visible={closing !== null}
        title={closing?.to === 'resolved' ? t('moderation.admin.security.resolve') : t('moderation.admin.security.dismiss')}
        label={t('moderation.admin.security.resolutionLabel')}
        confirmLabel={t('moderation.common.confirm')}
        min={3}
        max={1000}
        loading={update.isPending}
        error={update.isError ? update.error.message : null}
        onClose={() => { setClosing(null); update.reset(); }}
        onConfirm={(resolution) => closing && update.mutate({ id: closing.event.id, status: closing.to, resolution }, { onSuccess: () => setClosing(null) })}
      />
    </Screen>
  );
}

/** Security events found by the server's detectors (abuse of reports, floods, suspicious rewards, refused staff calls). */
export function AdminSecurityScreen() {
  return <AdminGate>{() => <Events />}</AdminGate>;
}
