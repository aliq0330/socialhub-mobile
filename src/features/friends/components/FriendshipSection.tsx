import { View } from 'react-native';

import { Card, Text } from '@/shared/components';
import { formatRelativeTime } from '@/shared/utils';

import { useFriendCount, useFriendsList } from '../hooks/friendQueries';

import { RelationActions } from './RelationActions';
import { useT } from '@/core/i18n';

interface Props {
  userId: string;
  username: string;
  isMine: boolean;
}

/** Friend count, online status and the friend actions, shown on someone else's profile. */
export function FriendshipSection({ userId, username, isMine }: Props) {
  const t = useT();
  const count = useFriendCount(userId);
  const friends = useFriendsList();
  const friend = friends.data?.find((f) => f.userId === userId);
  const presence = friend ? (friend.online ? t('friends.friendshipSection.onlineNow') : friend.lastSeenAt ? t('friends.friendshipSection.lastSeenAgo', { value: formatRelativeTime(friend.lastSeenAt) }) : null) : null;

  return (
    <Card>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text variant="heading">{count.data === null || count.data === undefined ? '–' : count.data}</Text>
            <Text variant="caption" tone="secondary">
              {t('common.shared.friends')}</Text>
          </View>
          {presence ? (
            <Text variant="captionStrong" tone="secondary">
              {presence}
            </Text>
          ) : null}
        </View>
        {isMine ? null : <RelationActions userId={userId} name={username} />}
      </View>
    </Card>
  );
}
