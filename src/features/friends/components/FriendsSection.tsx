import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Badge, Button, Card, SectionHeader, Skeleton, Text } from '@/shared/components';

import { useFriendRequests, useFriendsList } from '../hooks/friendQueries';
import { isDemoSocial } from '../services';

/** Profile-tab card: friend count, requests waiting for you, and the doors to the friends screens. */
export function FriendsSection() {
  const router = useRouter();
  const friends = useFriendsList();
  const incoming = useFriendRequests('incoming');
  const online = friends.data?.filter((f) => f.online).length ?? 0;
  return (
    <View>
      <SectionHeader title="Friends" />
      <Card>
        {friends.isPending ? <Skeleton height={56} /> : null}
        <View style={{ gap: 12 }}>
          {friends.data ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Text variant="subheading">{friends.data.length === 1 ? '1 friend' : `${friends.data.length} friends`}</Text>
              {online > 0 ? <Badge label={`${online} online`} tone="primary" /> : null}
              {(incoming.data?.length ?? 0) > 0 ? <Badge label={`${incoming.data?.length ?? 0} request${incoming.data?.length === 1 ? '' : 's'}`} tone="warning" /> : null}
            </View>
          ) : null}
          {friends.isError ? <Text variant="caption" tone="secondary">Friends could not be loaded.</Text> : null}
          {isDemoSocial ? <Text variant="caption" tone="secondary">Demo people. Nothing here is real until Supabase is connected.</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="Friends" icon="people-outline" variant="secondary" fullWidth onPress={() => router.push('/friends')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Find people" icon="search-outline" fullWidth onPress={() => router.push('/find-friends')} />
            </View>
          </View>
        </View>
      </Card>
    </View>
  );
}
