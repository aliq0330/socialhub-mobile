import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, ListRow, StatCell } from '@/shared/components';

import { useEconomyMe } from '../hooks/useEconomy';
import { useRewardsSummary } from '../hooks/useRewards';

/** Profile number: my level. */
export function LevelStat() {
  const t = useT();
  const summary = useRewardsSummary();
  return <StatCell value={summary.data ? formatNumber(summary.data.level) : '–'} label={t('profile.stats.levelLabel')} onPress={() => router.push(ROUTES.rewards)} />;
}

/** Profile row: the reward centre, with what is waiting to be taken. */
export function RewardsRow() {
  const t = useT();
  const { colors } = useTheme();
  const me = useEconomyMe().data;
  const waiting = me ? me.missionsReady + (me.loginClaimable ? 1 : 0) : 0;
  return (
    <ListRow
      icon="trophy"
      iconColor={colors.covers.coin}
      title={t('rewards.center.title')}
      subtitle={waiting > 0 ? t('profile.links.rewardReady') : undefined}
      trailing={waiting > 0 ? <Badge label={formatNumber(waiting)} tone="primary" /> : undefined}
      onPress={() => router.push(ROUTES.rewards)}
    />
  );
}

/** Profile row: gifts, with how many are new. */
export function GiftsRow() {
  const t = useT();
  const { colors } = useTheme();
  const unseen = useEconomyMe().data?.giftsUnseen ?? 0;
  return (
    <ListRow
      icon="gift"
      iconColor={colors.covers.words}
      title={t('rewards.gifts.title')}
      trailing={unseen > 0 ? <Badge label={formatNumber(unseen)} tone="primary" /> : undefined}
      onPress={() => router.push(ROUTES.rewardsGifts)}
    />
  );
}
