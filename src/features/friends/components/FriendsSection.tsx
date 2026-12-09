import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Badge, Button, Card, SectionHeader, Skeleton, Text } from '@/shared/components';

import { useFriendRequests, useFriendsList } from '../hooks/friendQueries';
import { isDemoSocial } from '../services';
import { useT } from '@/core/i18n';

/** Profile-tab card: friend count, requests waiting for you, and the doors to the friends screens. */
export function FriendsSection() {
  const t = useT();
  const router = useRouter();
  const friends = useFriendsList();
  const incoming = useFriendRequests('incoming');
  const online = friends.data?.filter((f) => f.online).length ?? 0;
  return (
    <View>
      <SectionHeader title={t('common.shared.friends')} />
      <Card>
        {friends.isPending ? <Skeleton height={56} /> : null}
        <View style={{ gap: 12 }}>
          {friends.data ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Text variant="subheading">{t('friends.friendsSection.friendCount', { count: friends.data.length })}</Text>
              {online > 0 ? <Badge label={t('friends.friendsSection.onlineCount', { count: online })} tone="primary" /> : null}
              {(incoming.data?.length ?? 0) > 0 ? <Badge label={t('friends.friendsSection.requestCount', { count: incoming.data?.length ?? 0 })} tone="warning" /> : null}
            </View>
          ) : null}
          {friends.isError ? <Text variant="caption" tone="secondary">{t('friends.friendsSection.friendsCouldLoaded')}</Text> : null}
          {isDemoSocial ? <Text variant="caption" tone="secondary">{t('friends.friendsSection.demoPeopleNothingHereReal')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={t('common.shared.friends')} icon="people-outline" variant="secondary" fullWidth onPress={() => router.push('/friends')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('common.shared.findPeople')} icon="search-outline" fullWidth onPress={() => router.push('/find-friends')} />
            </View>
          </View>
        </View>
      </Card>
    </View>
  );
}
