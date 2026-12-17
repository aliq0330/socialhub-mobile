import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { Badge, StatCell } from '@/shared/components';

import { useRewardsSummary } from '../hooks/useRewards';

/** Profile stat: total XP. */
export function XpStat() {
  const t = useT();
  const summary = useRewardsSummary();
  return <StatCell value={summary.data ? formatNumber(summary.data.xp) : '–'} label={t('profile.stats.xp')} onPress={() => router.push(ROUTES.rewards)} />;
}

/** Profile badge next to the name: the current level. */
export function LevelBadge() {
  const t = useT();
  const summary = useRewardsSummary();
  if (!summary.data) return null;
  return <Badge label={t('profile.stats.level', { level: summary.data.level })} tone="primary" />;
}
