import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, formatRelative, useT, useTDynamic } from '@/core/i18n';
import { Avatar, Card, EmptyState, ErrorState, ListGroup, ListItem, ListRow, LoadingState, Screen, Sheet, StatCell, Text } from '@/shared/components';

import { AdminGate, StatGrid } from '../../components/AdminGate';
import { MoreButton } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useEconomyOverview, useRewardConfigs, useWalletTxs } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';

function Ledger() {
  const t = useT();
  const labels = useModerationLabels();
  const q = useWalletTxs(null);
  const rows = q.data?.pages.flat() ?? [];
  if (q.isPending) return <LoadingState layout="list" count={4} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  if (rows.length === 0) return <Text variant="caption" tone="secondary">{t('moderation.admin.economy.noTx')}</Text>;
  return (
    <>
      <Card padded={false}>
        {rows.map((x) => (
          <ListItem key={x.id} title={`${labels.txType(x.type)} · ${personLabel(x.user)}`} subtitle={formatRelative(x.createdAt)}
            trailing={<Text variant="bodyStrong" tone={x.amount > 0 ? 'success' : 'secondary'}>{x.amount > 0 ? '+' : '−'}{formatNumber(Math.abs(x.amount))}</Text>}
            onPress={x.user ? () => router.push(ROUTES.adminUser(x.user?.id ?? '')) : undefined} />
        ))}
      </Card>
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </>
  );
}

/** What each game pays at the moment (changed by migrations, never from the app). */
function RewardSettings() {
  const t = useT();
  const td = useTDynamic();
  const q = useRewardConfigs(true);
  if (q.isPending) return <LoadingState layout="list" count={4} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  if (q.data.length === 0) return <Text variant="caption" tone="secondary">{t('moderation.admin.economy.noConfigs')}</Text>;
  return (
    <ListGroup>
      {q.data.map((c) => (
        <ListRow
          key={c.gameId}
          icon="coin"
          title={td(`rewards.scopes.${c.gameId}`, c.gameId)}
          subtitle={c.eligible
            ? [t('moderation.admin.economy.configCoins', { join: c.coinParticipation, win: c.coinWin }), t('moderation.admin.economy.configXp', { join: c.participationXp, win: c.winXp }), c.dailyCoinCap === null ? null : t('moderation.admin.economy.configCap', { cap: c.dailyCoinCap })].filter(Boolean).join(' · ')
            : t('moderation.admin.economy.configOff')}
        />
      ))}
    </ListGroup>
  );
}

function Economy() {
  const t = useT();
  const q = useEconomyOverview();
  const [sheet, setSheet] = useState<'rewards' | 'ledger' | null>(null);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const e = q.data;
  if (!e.available) return <Screen><EmptyState icon="coin" title={t('moderation.admin.economy.unavailable')} /></Screen>;
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <StatCell value={formatNumber(e.coinsInCirculation)} label={t('moderation.admin.economy.circulation')} />
        <StatCell value={formatNumber(e.items)} label={t('moderation.admin.economy.items')} />
      </View>
      <ListGroup>
        <ListRow icon="gift" title={t('moderation.admin.economy.storeItems')} onPress={() => router.push(ROUTES.rewardsItems('global'))} />
        <ListRow icon="coin" title={t('moderation.admin.economy.rewardSettings')} subtitle={t('moderation.admin.economy.perGame')} onPress={() => setSheet('rewards')} />
        <ListRow icon="chart" title={t('moderation.admin.economy.ledger')} onPress={() => setSheet('ledger')} />
      </ListGroup>
      <Text variant="overline">{t('moderation.admin.home.more')}</Text>
      <StatGrid
        items={[
          { key: 'wallets', label: t('moderation.admin.economy.wallets'), value: e.wallets },
          { key: 'tx', label: t('moderation.admin.economy.tx24h'), value: e.tx24h },
          { key: 'earned', label: t('moderation.admin.economy.earned24h'), value: e.earned24h },
          { key: 'spent', label: t('moderation.admin.economy.spent24h'), value: e.spent24h },
          { key: 'gifts', label: t('moderation.admin.economy.gifts24h'), value: e.gifts24h },
          { key: 'adj', label: t('moderation.admin.economy.adjustments30d'), value: e.adminAdjustments30d },
          { key: 'flags', label: t('moderation.admin.economy.flags7d'), value: e.flags7d },
        ]}
      />
      {e.topEarners24h.length > 0 ? (
        <ListGroup title={t('moderation.admin.economy.topEarners')}>
          {e.topEarners24h.map((p) => (
            <ListRow key={p.id} leading={<Avatar name={personLabel(p)} uri={p.avatarUrl} userId={p.id} size={44} />} title={personLabel(p)} value={formatNumber(p.earned)} onPress={() => router.push(ROUTES.adminUser(p.id))} />
          ))}
        </ListGroup>
      ) : null}
      {e.recentFlags.length > 0 ? (
        <ListGroup title={t('moderation.admin.economy.flags')}>
          {e.recentFlags.map((f) => <ListRow key={f.id} icon="flag" title={`${f.kind}${f.gameId ? ` · ${f.gameId}` : ''}`} subtitle={`${personLabel(f.user)} · ${f.day}`} onPress={f.user ? () => router.push(ROUTES.adminUser(f.user?.id ?? '')) : undefined} />)}
        </ListGroup>
      ) : null}
      <Sheet scroll visible={sheet === 'rewards'} title={t('moderation.admin.economy.rewardSettings')} onClose={() => setSheet(null)}>
        {sheet === 'rewards' ? <RewardSettings /> : null}
      </Sheet>
      <Sheet scroll visible={sheet === 'ledger'} title={t('moderation.admin.economy.ledger')} onClose={() => setSheet(null)}>
        {sheet === 'ledger' ? <Ledger /> : null}
      </Sheet>
    </Screen>
  );
}

/** Economy monitoring (Phase 8 ledger): totals, the store, what games pay, every booking. Read-only; adjustments are made per user. */
export function AdminEconomyScreen() {
  return <AdminGate>{() => <Economy />}</AdminGate>;
}
