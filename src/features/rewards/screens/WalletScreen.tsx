import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Chip, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Rays, Screen, Text, type IconName } from '@/shared/components';

import { dayLabel } from '../components/dayLabel';
import { useEconomyLabels } from '../components/economyLabels';
import { useEconomyUser, useWalletHistory } from '../hooks/useEconomy';
import type { LedgerEntry, LedgerType } from '../types/economy';

const ICONS: Record<LedgerType, IconName> = {
  game_reward: 'gamepad',
  mission_reward: 'target',
  daily_login: 'gift',
  achievement_reward: 'trophy',
  store_purchase: 'cube-outline',
  gift: 'send',
  event_reward: 'calendar',
  season_reward: 'medal',
  admin_adjustment: 'shield',
};

type Filter = 'all' | 'earned' | 'spent';
const FILTERS = ['all', 'earned', 'spent'] as const;

/** The coin wallet and its ledger (every earning and spending, newest first). The balance only changes through server-side bookings. */
export function WalletScreen() {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const q = useWalletHistory();
  const [filter, setFilter] = useState<Filter>('all');
  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError || !q.data) return <Screen><ErrorState message={q.error?.message} onRetry={() => void q.refetch()} /></Screen>;
  const w = q.data.pages[0]?.wallet;
  if (!w) return <Screen><EmptyState icon="receipt-outline" title={t('rewards.wallet.empty')} /></Screen>;
  const entries = q.data.pages.flatMap((p) => p.entries).filter((e) => filter === 'all' || (filter === 'earned' ? e.amount > 0 : e.amount < 0));

  const title = (e: LedgerEntry): string => {
    const game = e.gameId && e.gameId !== 'global' ? labels.scope(e.gameId) : null;
    if (e.type === 'game_reward' && game) return t(e.won ? 'rewards.wallet.gameWin' : 'rewards.wallet.gameGame', { game });
    if (e.type === 'store_purchase' && e.itemId) return labels.item(e.itemId);
    if (e.type === 'store_purchase' && e.setOf) return t('rewards.wallet.set', { game: labels.scope(e.setOf) });
    if (e.type === 'store_purchase' && e.land) return t(`rewards.wallet.land.${e.land}`);
    if (e.type === 'gift' && e.toName) return t('rewards.wallet.giftTo', { name: e.toName });
    if (e.type === 'achievement_reward' && e.achievementId) return t('rewards.wallet.achievement', { title: labels.achievementTitle(e.achievementId) });
    if (e.type === 'mission_reward' && e.missionId) return labels.mission(e.missionId);
    return t(`rewards.wallet.type.${e.type}`);
  };

  return (
    <Screen gap={12} refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <View style={{ borderRadius: 28, overflow: 'hidden', backgroundColor: colors.medals[0].bottom, paddingBottom: 6 }}>
        <LinearGradient colors={[colors.medals[0].top, colors.medals[0].bottom]} style={{ borderRadius: 28, overflow: 'hidden', padding: 20, minHeight: 148, justifyContent: 'center' }}>
          <Rays color={colors.onAccent} opacity={0.2} />
          <View accessible accessibilityLabel={`${t('rewards.wallet.balance')}: ${formatNumber(w.balance)} ${t('rewards.center.coins')}`}>
            <Text variant="captionStrong" style={{ color: colors.onMedal }}>{t('rewards.wallet.balance')}</Text>
            <Text variant="display" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.onMedal, fontSize: 46, lineHeight: 54, letterSpacing: -2, paddingRight: 130 }}>{formatNumber(w.balance)}</Text>
            <Text variant="captionStrong" style={{ color: colors.onMedal }}>{t('rewards.center.coins')}</Text>
          </View>
          <Image source={ART.coins} accessibilityIgnoresInvertColors style={{ position: 'absolute', right: 10, top: 12, width: 128, height: 128 }} />
        </LinearGradient>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {FILTERS.map((f) => <Chip key={f} label={t(`rewards.wallet.filter.${f}`)} selected={filter === f} onPress={() => setFilter(f)} />)}
      </View>
      {entries.length === 0 ? (
        <EmptyState icon="receipt-outline" title={t('rewards.wallet.empty')} description={t('rewards.wallet.emptyHint')} />
      ) : (
        <ListGroup>
          {entries.map((e) => (
            <ListRow
              key={e.id}
              icon={e.type === 'game_reward' && e.gameId === 'trivia' ? 'smile' : ICONS[e.type]}
              title={title(e)}
              subtitle={dayLabel(e.createdAt)}
              trailing={
                <Text variant="bodyStrong" style={{ color: e.amount > 0 ? colors.success : colors.text }}>
                  {e.amount > 0 ? '+' : '−'}{formatNumber(Math.abs(e.amount))}
                </Text>
              }
            />
          ))}
        </ListGroup>
      )}
      {q.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
    </Screen>
  );
}
