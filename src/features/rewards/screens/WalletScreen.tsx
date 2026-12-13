import { View } from 'react-native';

import { formatNumber, formatRelative, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text } from '@/shared/components';

import { useEconomyLabels } from '../components/economyLabels';
import { useEconomyUser, useWalletHistory } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  totals: { flexDirection: 'row' as const, gap: t.spacing.xl, flexWrap: 'wrap' as const },
});

/** The coin wallet and its ledger (every earning and spending, newest first). The balance only changes through server-side bookings. */
export function WalletScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const q = useWalletHistory();
  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError || !q.data) return <Screen><ErrorState message={q.error?.message} onRetry={() => void q.refetch()} /></Screen>;
  const w = q.data.pages[0]?.wallet;
  if (!w) return <Screen><EmptyState icon="receipt-outline" title={t('rewards.wallet.empty')} /></Screen>;
  const entries = q.data.pages.flatMap((p) => p.entries);
  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <View style={styles.gap}>
        <Card style={{ gap: 8 }}>
          <Text variant="overline" tone="secondary">{t('rewards.wallet.balance')}</Text>
          <Text variant="title">{t('rewards.rewardsSection.coins', { coins: formatNumber(w.balance) })}</Text>
          <View style={styles.totals}>
            <Text variant="caption" tone="secondary">{t('rewards.wallet.earned', { coins: formatNumber(w.totalEarned) })}</Text>
            <Text variant="caption" tone="secondary">{t('rewards.wallet.spent', { coins: formatNumber(w.totalSpent) })}</Text>
          </View>
        </Card>
        {entries.length === 0 ? (
          <EmptyState icon="receipt-outline" title={t('rewards.wallet.empty')} description={t('rewards.wallet.emptyHint')} />
        ) : (
          <Card>
            {entries.map((e) => (
              <ListItem
                key={e.id}
                title={t(`rewards.wallet.type.${e.type}`)}
                subtitle={`${e.gameId ? `${labels.scope(e.gameId)} · ` : ''}${formatRelative(e.createdAt)}`}
                trailing={<Text variant="bodyStrong" tone={e.amount > 0 ? 'primary' : 'secondary'}>{e.amount > 0 ? '+' : '−'}{formatNumber(Math.abs(e.amount))}</Text>}
              />
            ))}
          </Card>
        )}
        {q.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
      </View>
    </Screen>
  );
}
