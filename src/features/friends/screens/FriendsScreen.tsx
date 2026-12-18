import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { Button, Card, Chip, DemoDataNotice, EmptyState, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';
import { formatRelativeTime } from '@/shared/utils';

import { PersonRow } from '../components/PersonRow';
import {
  errorMessageOf,
  useBlockedUsers,
  useCancelRequest,
  useFriendRequests,
  useFriendsList,
  useRespondToRequest,
  useUnblockUser,
} from '../hooks/friendQueries';
import { isDemoSocial } from '../services';
import { useT } from '@/core/i18n';

type Tab = 'friends' | 'requests' | 'blocked';

function FriendsTab() {
  const t = useT();
  const router = useRouter();
  const friends = useFriendsList();
  if (friends.isPending) return <LoadingState layout="list" count={4} />;
  if (friends.isError) return <ErrorState title={t('friends.friendsTab.couldLoadFriends')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => void friends.refetch()} />;
  if (friends.data.length === 0) {
    return <EmptyState icon="people-outline" title={t('friends.friendsTab.friendsYet')} description={t('friends.friendsTab.searchPeopleKnowSendRequest')} actionLabel={t('common.shared.findPeople')} onAction={() => router.push('/find-friends')} />;
  }
  // Online friends first, then most recently seen.
  const sorted = [...friends.data].sort((a, b) => Number(b.online) - Number(a.online) || (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''));
  return (
    <View style={{ gap: 8 }}>
      {sorted.map((f) => (
        <Card key={f.userId} padded={false}>
          <PersonRow
            person={f}
            online={f.online}
            subtitle={f.online ? t('friends.friendsTab.onlineNow') : f.lastSeenAt ? t('friends.friendshipSection.lastSeenAgo', { value: formatRelativeTime(f.lastSeenAt) }) : `@${f.username}`}
            onPress={() => router.push(ROUTES.user(f.username))}
          />
        </Card>
      ))}
    </View>
  );
}

function RequestsTab() {
  const t = useT();
  const router = useRouter();
  const incoming = useFriendRequests('incoming');
  const outgoing = useFriendRequests('outgoing');
  const respond = useRespondToRequest();
  const cancel = useCancelRequest();
  const failure = respond.error ?? cancel.error;

  if (incoming.isPending || outgoing.isPending) return <LoadingState layout="list" count={3} />;
  if (incoming.isError || outgoing.isError) {
    return <ErrorState title={t('friends.requestsTab.couldLoadRequests')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => { void incoming.refetch(); void outgoing.refetch(); }} />;
  }
  if (incoming.data.length === 0 && outgoing.data.length === 0) {
    return <EmptyState icon="mail-open-outline" title={t('friends.requestsTab.pendingRequests')} description={t('friends.requestsTab.requestsSendReceiveShowUp')} />;
  }
  return (
    <View style={{ gap: 16 }}>
      {failure ? <Notice tone="error" message={errorMessageOf(failure)} /> : null}
      {incoming.data.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text variant="captionStrong" tone="secondary">{t('friends.requestsTab.received')}</Text>
          {incoming.data.map((r) => (
            <Card key={r.id} padded={false}>
              <PersonRow
                person={r}
                onPress={() => router.push(ROUTES.user(r.username))}
                trailing={
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Button label={t('common.shared.accept')} compact onPress={() => respond.mutate({ requestId: r.id, accept: true })} disabled={respond.isPending} />
                    <Button label={t('common.shared.decline')} compact variant="ghost" onPress={() => respond.mutate({ requestId: r.id, accept: false })} disabled={respond.isPending} />
                  </View>
                }
              />
            </Card>
          ))}
        </View>
      ) : null}
      {outgoing.data.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text variant="captionStrong" tone="secondary">{t('friends.requestsTab.sent')}</Text>
          {outgoing.data.map((r) => (
            <Card key={r.id} padded={false}>
              <PersonRow
                person={r}
                subtitle={`@${r.username} · ${formatRelativeTime(r.createdAt)}`}
                onPress={() => router.push(ROUTES.user(r.username))}
                trailing={<Button label={t('common.shared.cancel')} compact variant="secondary" onPress={() => cancel.mutate(r.id)} disabled={cancel.isPending} />}
              />
            </Card>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function BlockedTab() {
  const t = useT();
  const blocked = useBlockedUsers();
  const unblock = useUnblockUser();
  if (blocked.isPending) return <LoadingState layout="list" count={2} />;
  if (blocked.isError) return <ErrorState title={t('friends.blockedTab.couldLoadBlockedPeople')} onRetry={() => void blocked.refetch()} />;
  if (blocked.data.length === 0) return <EmptyState icon="ban-outline" title={t('friends.blockedTab.nobodyBlocked')} description={t('friends.blockedTab.peopleBlockTFindSend')} />;
  const confirm = (id: string, name: string) =>
    Alert.alert(t('friends.blockedTab.unblock', { name }), t('friends.blockedTab.theyAbleFindSendRequest'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('common.shared.unblock'), onPress: () => unblock.mutate(id) },
    ]);
  return (
    <View style={{ gap: 8 }}>
      {unblock.isError ? <Notice tone="error" message={errorMessageOf(unblock.error)} /> : null}
      {blocked.data.map((b) => (
        <Card key={b.userId} padded={false}>
          <PersonRow person={b} trailing={<Button label={t('common.shared.unblock')} compact variant="secondary" onPress={() => confirm(b.userId, b.displayName ?? b.username)} disabled={unblock.isPending} />} />
        </Card>
      ))}
    </View>
  );
}

/** Friends, requests (received and sent) and blocked people in one screen. */
export function FriendsScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'blocked' || params.tab === 'requests' ? params.tab : 'friends');
  const incoming = useFriendRequests('incoming');
  const pending = incoming.data?.length ?? 0;
  return (
    <Screen headerRight={<Button label={t('friends.friendsScreen.find')} icon="search-outline" compact onPress={() => router.push('/find-friends')} />}>
      {isDemoSocial ? <DemoDataNotice message={t('friends.friendsScreen.demoPeopleSignRealAccount')} /> : null}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label={t('common.shared.friends')} selected={tab === 'friends'} onPress={() => setTab('friends')} />
        <Chip label={pending > 0 ? t('friends.friendsScreen.requests', { pending }) : t('friends.friendsScreen.requests2')} selected={tab === 'requests'} onPress={() => setTab('requests')} />
        <Chip label={t('friends.friendsScreen.blocked')} selected={tab === 'blocked'} onPress={() => setTab('blocked')} />
      </View>
      {tab === 'friends' ? <FriendsTab /> : null}
      {tab === 'requests' ? <RequestsTab /> : null}
      {tab === 'blocked' ? <BlockedTab /> : null}
    </Screen>
  );
}
