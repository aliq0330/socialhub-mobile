import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, formatRelative, useT } from '@/core/i18n';
import { Badge, Button, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, PersonLine, TextPrompt, byLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { REASON_MAX, REASON_MIN } from '../../domain/policy';
import { useAdminRoom, useAdminRooms, useCloseRoom } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';

function Rooms() {
  const t = useT();
  const q = useAdminRooms();
  const rows = q.data?.pages.flat() ?? [];
  if (q.isPending) return <Screen><LoadingState layout="list" count={5} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} subtitle={t('moderation.admin.rooms.subtitle')}>
      {rows.length === 0 ? <EmptyState icon="cube-outline" title={t('moderation.admin.rooms.empty')} /> : (
        <Card padded={false}>
          {rows.map((r) => (
            <ListItem
              key={r.id}
              title={r.name}
              subtitle={`${personLabel(r.host)} · ${t('moderation.admin.rooms.counts', { people: r.participants, capacity: r.maxCapacity, mods: r.moderators, bans: r.bans })}`}
              trailing={r.openReports > 0 ? <Badge label={String(r.openReports)} tone="warning" icon="flag-outline" /> : r.status === 'locked' ? <Badge label={t('common.shared.locked')} /> : undefined}
              onPress={() => router.push(ROUTES.adminRoom(r.id))}
            />
          ))}
        </Card>
      )}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </Screen>
  );
}

function RoomDetail({ roomId }: { roomId: string }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAdminRoom(roomId);
  const close = useCloseRoom();
  const [closing, setClosing] = useState(false);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const r = q.data;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card>
        <View style={{ gap: 6 }}>
          <Text variant="subheading">{r.name}</Text>
          <Text variant="caption" tone="secondary">{`${r.venueId} · ${r.status} · ${r.access} · ${formatDateTime(r.createdAt)}`}</Text>
        </View>
      </Card>
      <Card padded={false}><PersonLine person={r.host} subtitle={t('common.shared.host')} onPress={r.host ? () => router.push(ROUTES.adminUser(r.host?.id ?? '')) : undefined} /></Card>
      <Text variant="overline">{t('moderation.admin.rooms.participants', { count: r.participants.length })}</Text>
      {r.participants.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.rooms.nobody')}</Text> : (
        <Card padded={false}>
          {r.participants.map((p) => (
            <PersonLine key={p.id} person={p}
              subtitle={[formatRelative(p.joinedAt), p.mutedUntil && Date.parse(p.mutedUntil) > Date.now() ? t('moderation.admin.rooms.mutedUntil', { when: formatDateTime(p.mutedUntil) }) : null].filter(Boolean).join(' · ')}
              trailing={p.moderator ? <Badge label={t('moderation.admin.rooms.moderator')} tone="info" /> : undefined}
              onPress={() => router.push(ROUTES.adminUser(p.id))} />
          ))}
        </Card>
      )}
      {r.bans.length > 0 ? <Text variant="overline">{t('moderation.admin.rooms.bans')}</Text> : null}
      {r.bans.length > 0 ? (
        <Card padded={false}>
          {r.bans.map((b) => <PersonLine key={b.id} person={b} subtitle={b.expiresAt ? t('moderation.admin.rooms.bannedUntil', { when: formatDateTime(b.expiresAt) }) : t('moderation.duration.permanent')} />)}
        </Card>
      ) : null}
      <Text variant="overline">{t('moderation.admin.user.actions')}</Text>
      {r.history.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.noActions')}</Text> : (
        <Card padded={false}>
          {r.history.map((a) => <ListItem key={a.id} title={labels.action(a.action)} subtitle={`${a.target ? `${personLabel(a.target)} · ` : ''}${byLine(a.actor, a.createdAt)}`} />)}
        </Card>
      )}
      {r.status !== 'closed' ? <Button label={t('moderation.admin.rooms.close')} icon="close-circle-outline" variant="secondary" onPress={() => setClosing(true)} /> : null}
      <TextPrompt
        visible={closing}
        title={t('moderation.admin.rooms.close')}
        message={t('moderation.admin.rooms.closeHint')}
        label={t('moderation.restrict.reason')}
        confirmLabel={t('moderation.admin.rooms.close')}
        min={REASON_MIN}
        max={REASON_MAX}
        destructive
        loading={close.isPending}
        error={close.isError ? close.error.message : null}
        onClose={() => { setClosing(false); close.reset(); }}
        onConfirm={(reason) => close.mutate({ roomId, reason }, { onSuccess: () => setClosing(false) })}
      />
    </Screen>
  );
}

/** Live virtual rooms with their people, moderators, bans and open reports. */
export function AdminRoomsScreen() {
  return <AdminGate>{() => <Rooms />}</AdminGate>;
}

/** One room: who is in it, bans, moderation history; staff can close it (everyone is moved out, a live event ends). */
export function AdminRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminGate>{() => <RoomDetail roomId={String(id ?? '')} />}</AdminGate>;
}
