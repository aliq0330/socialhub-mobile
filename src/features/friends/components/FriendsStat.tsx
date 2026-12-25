import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, ListRow, StatCell } from '@/shared/components';

import { useFriendsSummary } from '../hooks/friendQueries';

/** Profile number: how many friends. */
export function FriendsStat() {
  const t = useT();
  const mine = useFriendsSummary().data;
  return <StatCell value={mine ? formatNumber(mine.friends) : '–'} label={t('profile.stats.friends')} onPress={() => router.push(ROUTES.friends)} />;
}

/** Profile row: my friends, who is online, and requests that wait for me. */
export function FriendsRow() {
  const t = useT();
  const { colors } = useTheme();
  const mine = useFriendsSummary().data;
  const requests = mine?.incoming ?? 0;
  const online = mine?.online ?? 0;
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
