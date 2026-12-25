import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { chatServices } from '@/features/chat/public';
import { AddFriendAction } from '@/features/friends';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { ActionMenu, Avatar, Badge, Button, EmptyState, ListGroup, ListRow, LoadMore, Notice, Screen, SearchField, Segmented, Text, type MenuAction } from '@/shared/components';
import { useSettled } from '@/shared/paging';
import { confirmAction } from '@/shared/utils';

import { isHost, isStaff } from '../engine/rules';
import { EVENT_ROLES, type EventParticipant, type EventRole } from '../engine/types';
import { useEvent, useEventAction, useEventPeople, useEventPeopleMeta, useFriendsToInvite, useInvitedCount } from '../hooks/eventQueries';
import { PARTICIPANT_STATUS_LABEL, ROLE_LABEL } from '../labels';
import { eventsService } from '../services';

type Tab = 'going' | 'invited';

/** Who is coming, with the way to write to them or add them; the organizer's tools open from a person's row. */
export function EventPeopleScreen({ eventId }: { eventId: string }) {
  const t = useT();
  const me = useCurrentUserId();
  const eventQuery = useEvent(eventId);
  const event = eventQuery.data;
  const staff = event ? isStaff(event, me) : false;
  const host = event ? isHost(event, me) : false;
  const canInvite = event ? host || (event.myStatus === 'going' && event.myRole === 'co_host') : false;
  const action = useEventAction();
  const [tab, setTab] = useState<Tab>('going');
  const [search, setSearch] = useState('');
  const term = useSettled(search);
  const people = useEventPeople(eventId, tab, term, event !== undefined);
  const meta = useEventPeopleMeta(eventId, (people.data ?? []).map((p) => p.userId));
  const invited = useInvitedCount(eventId, staff);
  const friends = useFriendsToInvite(eventId, term, canInvite && tab === 'invited');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<EventParticipant | null>(null);

  if (eventsService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} /></Screen>;
  if (eventQuery.isError || people.isError) return <Screen><EmptyState icon="people-outline" title={t('events.detail.notFoundTitle')} description={t('events.detail.notFoundDescription')} /></Screen>;
  if (!event || (!people.data && !search)) return <Screen><Text variant="body" tone="secondary">{t('events.detail.loading')}</Text></Screen>;

  const run = async (fn: () => Promise<{ ok: true; value: unknown } | { ok: false; error: { message: string } }>) => {
    setError(null);
    try {
      await action.run(fn);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('events.errors.unknown'));
    }
  };

  const message = async (userId: string) => {
    setError(null);
    const r = await chatServices.chat.startDirect(userId);
    if (r.ok) router.push(ROUTES.chat(r.value));
    else setError(r.error.message);
  };

  const shown = people.data ?? [];
  const by = (status: EventParticipant['status']) => shown.filter((p) => p.status === status);
  const known = new Set(shown.map((p) => p.userId));
  const inviteable = (friends.data ?? []).filter((f) => !known.has(f.userId));

  const line = (p: EventParticipant) => {
    if (p.userId === event.ownerId) return t('events.roles.host');
    if (p.role !== 'audience') return ROLE_LABEL[p.role];
    const m = meta[p.userId];
    if (p.userId === me) return t('events.people.you');
    if (m?.friend) return t('events.people.friend');
    if (m && m.mutual > 0) return t('events.people.mutual', { count: m.mutual });
    return m?.newMember ? t('events.people.newMember') : `@${p.username}`;
  };

  const contact = (p: EventParticipant) => {
    const m = meta[p.userId];
    if (p.userId === me || !m) return undefined;
    if (m.friend || p.userId === event.ownerId) return <Button label={t('events.people.message')} variant="secondary" compact onPress={() => void message(p.userId)} />;
    return <AddFriendAction result={{ userId: p.userId, username: p.username, displayName: p.displayName, avatarUrl: p.avatarUrl, relation: m.requested ? 'outgoing' : 'none', mutual: m.mutual }} />;
  };

  const open = (p: EventParticipant) => {
    if (staff && p.userId !== event.ownerId && p.userId !== me) setSelected(p);
    else router.push(ROUTES.user(p.username));
  };

  const row = (p: EventParticipant, trailing = contact(p)) => (
    <ListRow key={p.userId} leading={<Avatar name={p.displayName} userId={p.userId} uri={p.avatarUrl} size={44} />} title={p.displayName} subtitle={line(p)} actions={trailing} chevron={false} onPress={() => open(p)} />
  );

  const group = (title: string | undefined, list: EventParticipant[], trailing?: (p: EventParticipant) => React.ReactNode) =>
    list.length === 0 ? null : <ListGroup title={title}>{list.map((p) => (trailing ? row(p, trailing(p) as never) : row(p)))}</ListGroup>;

  const answers = (p: EventParticipant) =>
    canInvite ? (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Button label={t('events.people.accept')} compact disabled={action.isPending} onPress={() => void run(() => eventsService.respondToRequest(event.id, p.userId, true))} />
        <Button label={t('events.people.decline')} variant="secondary" compact disabled={action.isPending} onPress={() => void run(() => eventsService.respondToRequest(event.id, p.userId, false))} />
      </View>
    ) : null;

  const manage: MenuAction[] = selected
    ? [
        { key: 'profile', label: t('events.people.profile'), icon: 'profile', onPress: () => router.push(ROUTES.user(selected.username)) },
        ...(canInvite && selected.status === 'going'
          ? EVENT_ROLES.filter((r) => r !== 'co_host' || host).map((r: EventRole) => ({ key: r, label: ROLE_LABEL[r], selected: selected.role === r, onPress: () => void run(() => eventsService.setRole(event.id, selected.userId, r)) }))
          : []),
        { key: 'remove', label: t('events.people.remove'), icon: 'close', danger: true, onPress: () => void run(() => eventsService.remove(event.id, selected.userId, false)) },
        ...(canInvite
          ? [{ key: 'block', label: t('events.people.block'), icon: 'ban' as const, danger: true, onPress: () => confirmAction({ title: t('events.people.block'), message: t('events.people.confirmBlock', { name: selected.displayName }), confirmLabel: t('events.people.block'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void run(() => eventsService.remove(event.id, selected.userId, true)) }) }]
          : []),
      ]
    : [];

  return (
    <Screen gap={12} refreshing={people.isRefetching} onRefresh={() => void people.refetch()}>
      <SearchField value={search} onChangeText={setSearch} placeholder={t('events.people.search')} />
      <Segmented<Tab>
        accessibilityLabel={t('events.people.title')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'going', label: t('events.people.goingCount', { count: event.goingCount }) },
          { value: 'invited', label: staff ? t('events.people.invitedCount', { count: invited.data ?? 0 }) : t('events.people.invited') },
        ]}
      />
      {error ? <Notice tone="error" message={error} /> : null}

      {tab === 'going' ? (
        <>
          {group(t('events.people.requests'), staff ? by('requested') : [], answers)}
          {group(undefined, by('going'))}
          {group(t('events.people.waitlist'), staff ? by('waitlisted') : [], () => <Badge label={PARTICIPANT_STATUS_LABEL.waitlisted} />)}
          {group(t('events.people.removed'), staff ? [...by('removed'), ...by('blocked')] : [], (p) => <Badge label={PARTICIPANT_STATUS_LABEL[p.status]} />)}
          <LoadMore query={people} />
        </>
      ) : (
        <>
          {!staff ? <Text variant="body" tone="secondary">{t('events.people.invitedHidden')}</Text> : null}
          {group(undefined, staff ? by('invited') : [], (p) =>
            canInvite ? <Button label={t('events.people.cancelInvite')} variant="ghost" compact onPress={() => void run(() => eventsService.cancelInvitation(event.id, p.userId))} /> : null)}
          <LoadMore query={people} />
          {canInvite && event.status !== 'ended' && event.status !== 'cancelled' ? (
            inviteable.length === 0 && !friends.hasNextPage ? (
              <Text variant="body" tone="secondary">{t('events.people.noFriendsToInvite')}</Text>
            ) : (
              <ListGroup title={t('events.people.inviteFriends')}>
                {inviteable.map((f) => (
                  <ListRow
                    key={f.userId}
                    leading={<Avatar name={f.displayName ?? f.username} userId={f.userId} uri={f.avatarUrl} size={44} />}
                    title={f.displayName ?? f.username}
                    subtitle={`@${f.username}`}
                    trailing={<Button label={t('events.people.invite')} compact variant="secondary" disabled={action.isPending} onPress={() => void run(() => eventsService.invite(event.id, f.userId))} />}
                  />
                ))}
                <LoadMore query={friends} compact />
              </ListGroup>
            )
          ) : null}
        </>
      )}

      <ActionMenu visible={selected !== null} title={selected?.displayName} actions={manage} onClose={() => setSelected(null)} />
    </Screen>
  );
}
