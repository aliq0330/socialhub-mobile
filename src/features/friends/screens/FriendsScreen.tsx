import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { chatServices } from '@/features/chat/public';
import { Avatar, Button, DemoDataNotice, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, LoadMore, Notice, Screen, SearchField, Segmented } from '@/shared/components';
import { useSettled } from '@/shared/paging';
import { formatRelativeTime } from '@/shared/utils';

import {
  errorMessageOf,
  useBlockedUsers,
  useCancelRequest,
  useFriendRequests,
  useFriends,
  useFriendsSummary,
  useMutualFriends,
  useRespondToRequest,
  useUnblockUser,
} from '../hooks/friendQueries';
import { useFriendPlaces } from '../hooks/useFriendPlaces';
import { isDemoSocial } from '../services';
import { displayNameOf, type Friend, type FriendRequest, type PersonCard } from '../types';

type Tab = 'friends' | 'requests';
/** With fewer friends than this the list is read at a glance and needs no search. */
const SEARCH_FROM = 12;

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
              actions={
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
  return (
    <View style={{ gap: 8 }}>
      {error ? <Notice tone="error" message={error} /> : null}
      <ListGroup title={t('friends.friendsTab.yourFriends')}>
        {friends.map((f) => (
          <ListRow
            key={f.userId}
            leading={<Face person={f} ring={f.online} />}
            title={displayNameOf(f)}
            subtitle={places[f.userId]?.here ?? (f.online ? t('friends.friendsTab.onlineNow') : f.lastSeenAt ? formatRelativeTime(f.lastSeenAt) : `@${f.username}`)}
            chevron={false}
            onPress={() => router.push(ROUTES.user(f.username))}
            actions={<IconButton icon="messages" label={t('friends.friendsTab.message', { name: displayNameOf(f) })} onPress={() => void message(f.userId)} />}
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
            actions={<Button label={t('common.shared.cancel')} compact variant="secondary" disabled={cancel.isPending} onPress={() => cancel.mutate(r.id)} />}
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
  const people = blocked.data ?? [];
  const confirm = (id: string, name: string) =>
    Alert.alert(t('friends.blockedTab.unblock', { name }), t('friends.blockedTab.theyAbleFindSendRequest'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('common.shared.unblock'), onPress: () => unblock.mutate(id) },
    ]);
  return (
    <View style={{ gap: 12 }}>
      {unblock.isError ? <Notice tone="error" message={errorMessageOf(unblock.error)} /> : null}
      {people.length === 0 ? (
        <EmptyState icon="ban" title={t('friends.blockedTab.nobodyBlocked')} description={t('friends.blockedTab.peopleBlockTFindSend')} />
      ) : (
        <ListGroup>
          {people.map((b) => (
            <ListRow key={b.userId} leading={<Face person={b} />} title={displayNameOf(b)} subtitle={formatDate(b.blockedAt, 'dayMonth')} chevron={false} trailing={<Button label={t('friends.blockedTab.remove')} compact variant="secondary" onPress={() => confirm(b.userId, displayNameOf(b))} disabled={unblock.isPending} />} />
          ))}
        </ListGroup>
      )}
      <LoadMore query={blocked} />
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
  const [search, setSearch] = useState('');
  const term = useSettled(search).trim();
  const summary = useFriendsSummary();
  const friends = useFriends(term);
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
  const loading = (friends.isPending && term === '') || incoming.isPending;
  const many = (summary.data?.friends ?? 0) > SEARCH_FROM;

  return (
    <Screen gap={12} refreshing={friends.isRefetching} onRefresh={() => { void summary.refetch(); void friends.refetch(); void incoming.refetch(); void outgoing.refetch(); }}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="plus" variant="solid" label={t('common.shared.findPeople')} onPress={() => router.push(ROUTES.findFriends)} /> }} />
      {isDemoSocial ? <DemoDataNotice message={t('friends.friendsScreen.demoPeopleSignRealAccount')} /> : null}
      <Segmented<Tab>
        accessibilityLabel={t('common.shared.friends')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'friends', label: t('friends.friendsScreen.friendsCount', { count: summary.data?.friends ?? mine.length }) },
          { value: 'requests', label: t('friends.friendsScreen.requestsCount', { count: summary.data?.incoming ?? waiting.length }) },
        ]}
      />
      {loading ? <LoadingState layout="list" count={4} /> : null}
      {failed ? <ErrorState title={t('friends.friendsTab.couldLoadFriends')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => { void friends.refetch(); void incoming.refetch(); }} /> : null}
      {!loading && !failed ? (
        <>
          <Incoming requests={waiting} />
          <LoadMore query={incoming} compact />
          {tab === 'friends' && many ? <SearchField value={search} onChangeText={setSearch} placeholder={t('messages.newChat.searchFriends')} /> : null}
          {tab === 'friends' ? (
            friends.isPending ? (
              <LoadingState layout="list" count={3} />
            ) : mine.length === 0 && term !== '' ? (
              <EmptyState icon="search" title={t('messages.newChat.noMatch')} />
            ) : mine.length === 0 ? (
              <EmptyState icon="people-outline" title={t('friends.friendsTab.friendsYet')} description={t('friends.friendsTab.searchPeopleKnowSendRequest')} actionLabel={t('common.shared.findPeople')} onAction={() => router.push(ROUTES.findFriends)} />
            ) : (
              <>
                <Mine friends={mine} />
                <LoadMore query={friends} />
              </>
            )
          ) : (
            <>
              <Outgoing requests={outgoing.data ?? []} />
              <LoadMore query={outgoing} />
              {waiting.length === 0 && (outgoing.data ?? []).length === 0 ? <EmptyState icon="mail-open-outline" title={t('friends.requestsTab.pendingRequests')} description={t('friends.requestsTab.requestsSendReceiveShowUp')} /> : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}
