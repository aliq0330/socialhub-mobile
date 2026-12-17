import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { StatCell } from '@/shared/components';

import { useMyCommunities } from '../hooks/communityQueries';

/** Profile stat: how many communities I am in. */
export function CommunitiesStat() {
  const t = useT();
  const mine = useMyCommunities();
  return <StatCell value={mine.data ? formatNumber(mine.data.length) : '–'} label={t('common.shared.communities')} onPress={() => router.push(ROUTES.communities)} />;
}
