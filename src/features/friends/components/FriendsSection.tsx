import { View } from 'react-native';

import { Avatar, Badge, Card, ListItem, QueryBoundary, SectionHeader } from '@/shared/components';

import { useFriends } from '../hooks/useFriends';

export function FriendsSection() {
  const query = useFriends();
  return (
    <View>
      <SectionHeader title="Friends" subtitle="Demo list" />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={2}
        emptyTitle="No friends yet"
        emptyDescription="Add friends to see when they are online."
        emptyIcon="people-outline"
      >
        {(friends) => (
          <Card>
            {friends.slice(0, 4).map((friend) => (
              <ListItem
                key={friend.id}
                title={friend.displayName}
                subtitle={friend.online ? (friend.activity ?? 'Online') : 'Offline'}
                leading={<Avatar name={friend.displayName} size={40} online={friend.online} />}
                trailing={friend.online ? <Badge label="Online" tone="primary" /> : undefined}
              />
            ))}
          </Card>
        )}
      </QueryBoundary>
    </View>
  );
}
