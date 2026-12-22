import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useCurrentUserId, useProfileStats } from '@/features/account/public';
import { StatCell } from '@/shared/components';

/** Profile number: how many events I joined. */
export function EventsStat() {
  const t = useT();
  const stats = useProfileStats(useCurrentUserId()).data;
  return <StatCell value={stats ? formatNumber(stats.events) : '–'} label={t('profile.stats.events')} onPress={() => router.push(ROUTES.events)} />;
}
