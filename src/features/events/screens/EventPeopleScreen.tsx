import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useFriendsList } from '@/features/friends';
import { Avatar, Badge, Button, Card, Chip, EmptyState, ListItem, Notice, Screen, SectionHeader, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils';

import { isHost, isStaff } from '../engine/rules';
import { EVENT_ROLES, type EventParticipant, type EventRole } from '../engine/types';
import { useEvent, useEventAction, useEventPeople } from '../hooks/eventQueries';
import { PARTICIPANT_STATUS_LABEL, ROLE_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm }, manage: { gap: t.spacing.sm, paddingBottom: t.spacing.md } });

export function EventPeopleScreen({ eventId }: { eventId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const eventQuery = useEvent(eventId);
  const event = eventQuery.data;
  const staff = event ? isStaff(event, me) : false;
  const host = event ? isHost(event, me) : false;
  const canInvite = event ? host || (event.myStatus === 'going' && event.myRole === 'co_host') : false;
  const people = useEventPeople(eventId, event !== undefined);
  const friends = useFriendsList();
  const action = useEventAction();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  if (eventsService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} /></Screen>;
  if (eventQuery.isError || people.isError) return <Screen><EmptyState icon="people-outline" title={t('events.detail.notFoundTitle')} description={t('events.detail.notFoundDescription')} /></Screen>;
  if (!event || !people.data) return <Screen><Text variant="body" tone="secondary">{t('events.detail.loading')}</Text></Screen>;

  const run = async (fn: () => Promise<{ ok: true; value: unknown } | { ok: false; error: { message: string } }>) => {
    setError(null);
    try {
      await action.run(fn);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('events.errors.unknown'));
    }
  };

  const by = (status: EventParticipant['status']) => people.data.filter((p) => p.status === status);
  const known = new Set(people.data.map((p) => p.userId));
  const inviteable = (friends.data ?? []).filter((f) => !known.has(f.userId));

  const row = (p: EventParticipant, actions?: React.ReactNode) => (
    <View key={p.userId}>
      <ListItem
        title={p.displayName}
        subtitle={`@${p.username}`}
        leading={<Avatar name={p.displayName} uri={p.avatarUrl} size={40} />}
        trailing={p.userId === event.ownerId ? <Badge label={t('events.roles.host')} tone="primary" /> : p.role !== 'audience' ? <Badge label={ROLE_LABEL[p.role]} /> : p.status !== 'going' ? <Badge label={PARTICIPANT_STATUS_LABEL[p.status]} /> : undefined}
      />
      {actions}
    </View>
  );

  const manageRow = (p: EventParticipant) => {
    if (!staff || p.userId === event.ownerId || p.userId === me) return row(p);
    const expanded = open === p.userId;
    return row(
      p,
      <View style={styles.manage}>
        <Button label={expanded ? t('events.people.close') : t('events.people.manage')} variant="ghost" compact onPress={() => setOpen(expanded ? null : p.userId)} />
        {expanded ? (
          <>
            {canInvite ? (
              <View style={styles.row}>
                {EVENT_ROLES.filter((r) => r !== 'co_host' || host).map((r: EventRole) => (
                  <Chip key={r} label={ROLE_LABEL[r]} selected={p.role === r} onPress={() => void run(() => eventsService.setRole(event.id, p.userId, r))} />
                ))}
              </View>
            ) : null}
            <View style={styles.row}>
              <Button label={t('events.people.remove')} variant="secondary" compact onPress={() => void run(() => eventsService.remove(event.id, p.userId, false))} />
              {canInvite ? (
                <Button label={t('events.people.block')} variant="secondary" compact onPress={() => confirmAction({ title: t('events.people.block'), message: t('events.people.confirmBlock', { name: p.displayName }), confirmLabel: t('events.people.block'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void run(() => eventsService.remove(event.id, p.userId, true)) })} />
              ) : null}
            </View>
          </>
        ) : null}
      </View>,
    );
  };

  const section = (title: string, list: EventParticipant[], render: (p: EventParticipant) => React.ReactNode) =>
    list.length === 0 ? null : (
      <Card key={title}>
        <SectionHeader title={`${title} (${list.length})`} />
        {list.map(render)}
      </Card>
    );

  return (
    <Screen refreshing={people.isRefetching} onRefresh={() => void people.refetch()}>
      <View style={styles.gap}>
        {error ? <Notice tone="error" message={error} /> : null}
        {section(t('events.people.requests'), staff ? by('requested') : [], (p) =>
          row(p, canInvite ? (
            <View style={styles.row}>
              <Button label={t('events.people.accept')} compact disabled={action.isPending} onPress={() => void run(() => eventsService.respondToRequest(event.id, p.userId, true))} />
              <Button label={t('events.people.decline')} variant="secondary" compact disabled={action.isPending} onPress={() => void run(() => eventsService.respondToRequest(event.id, p.userId, false))} />
            </View>
          ) : undefined))}
        {section(t('events.people.going'), by('going'), manageRow)}
        {section(t('events.people.waitlist'), staff ? by('waitlisted') : [], (p) => row(p))}
        {section(t('events.people.invited'), staff ? by('invited') : [], (p) =>
          row(p, canInvite ? <Button label={t('events.people.cancelInvite')} variant="ghost" compact onPress={() => void run(() => eventsService.cancelInvitation(event.id, p.userId))} /> : undefined))}
        {section(t('events.people.removed'), staff ? [...by('removed'), ...by('blocked')] : [], (p) => row(p))}
        {canInvite && event.status !== 'ended' && event.status !== 'cancelled' ? (
          <Card>
            <SectionHeader title={t('events.people.inviteFriends')} />
            {inviteable.length === 0 ? <Text variant="body" tone="secondary">{t('events.people.noFriendsToInvite')}</Text> : inviteable.map((f) => (
              <ListItem key={f.userId} title={f.displayName ?? f.username} subtitle={`@${f.username}`} leading={<Avatar name={f.displayName ?? f.username} uri={f.avatarUrl} size={40} />}
                trailing={<Button label={t('events.people.invite')} compact variant="secondary" disabled={action.isPending} onPress={() => void run(() => eventsService.invite(event.id, f.userId))} />} />
            ))}
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}
