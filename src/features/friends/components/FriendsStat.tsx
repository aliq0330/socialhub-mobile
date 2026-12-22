import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, ListRow, StatCell } from '@/shared/components';

import { useFriendRequests, useFriendsList } from '../hooks/friendQueries';

/** Profile number: how many friends. */
export function FriendsStat() {
  const t = useT();
  const friends = useFriendsList();
  return <StatCell value={friends.data ? formatNumber(friends.data.length) : '–'} label={t('profile.stats.friends')} onPress={() => router.push(ROUTES.friends)} />;
}

/** Profile row: my friends, who is online, and requests that wait for me. */
export function FriendsRow() {
  const t = useT();
  const { colors } = useTheme();
  const friends = useFriendsList();
  const requests = useFriendRequests('incoming').data?.length ?? 0;
  const online = friends.data?.filter((f) => f.online).length ?? 0;
  return (
    <ListRow
      icon="people"
      iconColor={colors.covers.trivia}
      title={t('common.shared.friends')}
      subtitle={t('friends.friendsSection.onlineCount', { count: online })}
      trailing={requests > 0 ? <Badge label={formatNumber(requests)} tone="primary" /> : undefined}
      onPress={() => router.push(ROUTES.friends)}
    />
  );
}
