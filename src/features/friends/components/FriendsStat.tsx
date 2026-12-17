import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { StatCell } from '@/shared/components';

import { useFriendsList } from '../hooks/friendQueries';

/** Profile stat: how many friends. */
export function FriendsStat() {
  const t = useT();
  const friends = useFriendsList();
  return <StatCell value={friends.data ? formatNumber(friends.data.length) : '–'} label={t('common.shared.friends')} onPress={() => router.push(ROUTES.friends)} />;
}
