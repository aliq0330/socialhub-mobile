import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { chatServices } from '@/features/chat/public';
import { Avatar, Button, DemoDataNotice, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Notice, Screen, Segmented } from '@/shared/components';
import { formatRelativeTime } from '@/shared/utils';

import {
  errorMessageOf,
  useBlockedUsers,
  useCancelRequest,
  useFriendRequests,
  useFriendsList,
  useMutualFriends,
  useRespondToRequest,
  useUnblockUser,
} from '../hooks/friendQueries';
import { useFriendPlaces } from '../hooks/useFriendPlaces';
import { isDemoSocial } from '../services';
import { displayNameOf, type Friend, type FriendRequest, type PersonCard } from '../types';

type Tab = 'friends' | 'requests';

function Face({ person, ring }: { person: PersonCard; ring?: boolean }) {
  return <Avatar name={displayNameOf(person)} userId={person.userId} uri={person.avatarUrl} size={44} ring={ring} />;
}

/** The people waiting for my answer, each with yes and no. */
function Incoming({ requests }: { requests: FriendRequest[] }) {
  const t = useT();
  const router = useRouter();
  const respond = useRespondToRequest();
  const ids = useMemo(() => requests.map((r) => r.userId), [requests]);
  const mutual = useMutualFriends(ids);
  if (requests.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      {respond.error ? <Notice tone="error" message={errorMessageOf(respond.error)} /> : null}
      <ListGroup title={t('friends.requestsTab.title')}>
        {requests.map((r) => {
          const count = mutual.data?.[r.userId] ?? 0;
          return (
            <ListRow
              key={r.id}
              leading={<Face person={r} />}
              title={displayNameOf(r)}
              subtitle={count > 0 ? t('friends.requestsTab.handleMutual', { username: r.username, count }) : `@${r.username}`}
              chevron={false}
              onPress={() => router.push(ROUTES.user(r.username))}
              trailing={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <IconButton icon="check" variant="solid" label={t('common.shared.accept')} disabled={respond.isPending} onPress={() => respond.mutate({ requestId: r.id, accept: true })} />
                  <IconButton icon="close" label={t('common.shared.decline')} disabled={respond.isPending} onPress={() => respond.mutate({ requestId: r.id, accept: false })} />
                </View>
              }
            />
          );
        })}
      </ListGroup>
    </View>
  );
}

function Mine({ friends }: { friends: Friend[] }) {
  const t = useT();
  const router = useRouter();
  const places = useFriendPlaces();
  const [error, setError] = useState<string | null>(null);

  const message = async (userId: string) => {
    setError(null);
    const r = await chatServices.chat.startDirect(userId);
    if (r.ok) router.push(ROUTES.chat(r.value));
    else setError(r.error.message);
  };
  // Online friends first, then most recently seen.
  const sorted = [...friends].sort((a, b) => Number(b.online) - Number(a.online) || (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''));
  return (
    <View style={{ gap: 8 }}>
      {error ? <Notice tone="error" message={error} /> : null}
      <ListGroup title={t('friends.friendsTab.yourFriends')}>
        {sorted.map((f) => (
          <ListRow
            key={f.userId}
            leading={<Face person={f} ring={f.online} />}
            title={displayNameOf(f)}
            subtitle={places[f.userId]?.venueName ?? (f.online ? t('friends.friendsTab.onlineNow') : f.lastSeenAt ? formatRelativeTime(f.lastSeenAt) : `@${f.username}`)}
            chevron={false}
            onPress={() => router.push(ROUTES.user(f.username))}
            trailing={<IconButton icon="messages" label={t('friends.friendsTab.message', { name: displayNameOf(f) })} onPress={() => void message(f.userId)} />}
          />
        ))}
      </ListGroup>
    </View>
  );
}

function Outgoing({ requests }: { requests: FriendRequest[] }) {
  const t = useT();
  const router = useRouter();
  const cancel = useCancelRequest();
  if (requests.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      {cancel.error ? <Notice tone="error" message={errorMessageOf(cancel.error)} /> : null}
      <ListGroup title={t('friends.requestsTab.sent')}>
        {requests.map((r) => (
          <ListRow
            key={r.id}
            leading={<Face person={r} />}
            title={displayNameOf(r)}
            subtitle={`@${r.username} · ${formatRelativeTime(r.createdAt)}`}
            chevron={false}
            onPress={() => router.push(ROUTES.user(r.username))}
            trailing={<Button label={t('common.shared.cancel')} compact variant="secondary" disabled={cancel.isPending} onPress={() => cancel.mutate(r.id)} />}
          />
        ))}
      </ListGroup>
    </View>
  );
}

function Blocked() {
  const t = useT();
  const blocked = useBlockedUsers();
  const unblock = useUnblockUser();
  if (blocked.isPending) return <LoadingState layout="list" count={2} />;
  if (blocked.isError) return <ErrorState title={t('friends.blockedTab.couldLoadBlockedPeople')} onRetry={() => void blocked.refetch()} />;
  const confirm = (id: string, name: string) =>
    Alert.alert(t('friends.blockedTab.unblock', { name }), t('friends.blockedTab.theyAbleFindSendRequest'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('common.shared.unblock'), onPress: () => unblock.mutate(id) },
    ]);
  return (
    <View style={{ gap: 12 }}>
      {unblock.isError ? <Notice tone="error" message={errorMessageOf(unblock.error)} /> : null}
      {blocked.data.length === 0 ? (
        <EmptyState icon="ban" title={t('friends.blockedTab.nobodyBlocked')} description={t('friends.blockedTab.peopleBlockTFindSend')} />
      ) : (
        <ListGroup>
          {blocked.data.map((b) => (
            <ListRow key={b.userId} leading={<Face person={b} />} title={displayNameOf(b)} subtitle={formatDate(b.blockedAt, 'dayMonth')} chevron={false} trailing={<Button label={t('friends.blockedTab.remove')} compact variant="secondary" onPress={() => confirm(b.userId, displayNameOf(b))} disabled={unblock.isPending} />} />
          ))}
        </ListGroup>
      )}
      <Notice icon="lock" message={t('friends.blockedTab.note')} />
    </View>
  );
}

/** Friends and friend requests. `?tab=blocked` (from the settings) shows the blocked people instead. */
export function FriendsScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'requests' ? 'requests' : 'friends');
  const friends = useFriendsList();
  const incoming = useFriendRequests('incoming');
  const outgoing = useFriendRequests('outgoing');

  if (params.tab === 'blocked') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('friends.blockedTab.title') }} />
        <Blocked />
      </Screen>
    );
  }

  const waiting = incoming.data ?? [];
  const mine = friends.data ?? [];
  const failed = friends.isError || incoming.isError;
  const loading = friends.isPending || incoming.isPending;

  return (
    <Screen gap={12} refreshing={friends.isRefetching} onRefresh={() => { void friends.refetch(); void incoming.refetch(); void outgoing.refetch(); }}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="plus" label={t('common.shared.findPeople')} onPress={() => router.push(ROUTES.findFriends)} /> }} />
      {isDemoSocial ? <DemoDataNotice message={t('friends.friendsScreen.demoPeopleSignRealAccount')} /> : null}
      <Segmented<Tab>
        accessibilityLabel={t('common.shared.friends')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'friends', label: t('friends.friendsScreen.friendsCount', { count: mine.length }) },
          { value: 'requests', label: t('friends.friendsScreen.requestsCount', { count: waiting.length }) },
        ]}
      />
      {loading ? <LoadingState layout="list" count={4} /> : null}
      {failed ? <ErrorState title={t('friends.friendsTab.couldLoadFriends')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => { void friends.refetch(); void incoming.refetch(); }} /> : null}
      {!loading && !failed ? (
        <>
          <Incoming requests={waiting} />
          {tab === 'friends' ? (
            mine.length === 0 ? (
              <EmptyState icon="people-outline" title={t('friends.friendsTab.friendsYet')} description={t('friends.friendsTab.searchPeopleKnowSendRequest')} actionLabel={t('common.shared.findPeople')} onAction={() => router.push(ROUTES.findFriends)} />
            ) : (
              <Mine friends={mine} />
            )
          ) : (
            <>
              <Outgoing requests={outgoing.data ?? []} />
              {waiting.length === 0 && (outgoing.data ?? []).length === 0 ? <EmptyState icon="mail-open-outline" title={t('friends.requestsTab.pendingRequests')} description={t('friends.requestsTab.requestsSendReceiveShowUp')} /> : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}
