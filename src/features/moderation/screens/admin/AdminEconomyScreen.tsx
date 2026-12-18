import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, formatRelative, useT } from '@/core/i18n';
import { Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text } from '@/shared/components';

import { AdminGate, StatGrid } from '../../components/AdminGate';
import { MoreButton, PersonLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useEconomyOverview, useWalletTxs } from '../../hooks/useAdmin';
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

function Economy() {
  const t = useT();
  const q = useEconomyOverview();
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const e = q.data;
  if (!e.available) return <Screen><EmptyState icon="wallet-outline" title={t('moderation.admin.economy.unavailable')} /></Screen>;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} subtitle={t('moderation.admin.economy.subtitle')}>
      <StatGrid
        items={[
          { key: 'circ', label: t('moderation.admin.economy.circulation'), value: e.coinsInCirculation },
          { key: 'wallets', label: t('moderation.admin.economy.wallets'), value: e.wallets },
          { key: 'tx', label: t('moderation.admin.economy.tx24h'), value: e.tx24h },
          { key: 'earned', label: t('moderation.admin.economy.earned24h'), value: e.earned24h },
          { key: 'spent', label: t('moderation.admin.economy.spent24h'), value: e.spent24h },
          { key: 'gifts', label: t('moderation.admin.economy.gifts24h'), value: e.gifts24h },
          { key: 'adj', label: t('moderation.admin.economy.adjustments30d'), value: e.adminAdjustments30d },
          { key: 'flags', label: t('moderation.admin.economy.flags7d'), value: e.flags7d },
        ]}
      />
      <Text variant="overline">{t('moderation.admin.economy.topEarners')}</Text>
      {e.topEarners24h.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.economy.noTx')}</Text> : (
        <Card padded={false}>
          {e.topEarners24h.map((p) => <PersonLine key={p.id} person={p} trailing={<Text variant="bodyStrong">{formatNumber(p.earned)}</Text>} onPress={() => router.push(ROUTES.adminUser(p.id))} />)}
        </Card>
      )}
      <Text variant="overline">{t('moderation.admin.economy.flags')}</Text>
      {e.recentFlags.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.economy.noFlags')}</Text> : (
        <Card padded={false}>
          {e.recentFlags.map((f) => <ListItem key={f.id} title={`${f.kind}${f.gameId ? ` · ${f.gameId}` : ''}`} subtitle={`${personLabel(f.user)} · ${f.day}`} onPress={f.user ? () => router.push(ROUTES.adminUser(f.user?.id ?? '')) : undefined} />)}
        </Card>
      )}
      <Text variant="overline">{t('moderation.admin.economy.ledger')}</Text>
      <Ledger />
    </Screen>
  );
}

/** Economy monitoring (Phase 8 ledger): totals, top earners, anti-farming flags and every booking. Read-only; adjustments are made per user. */
export function AdminEconomyScreen() {
  return <AdminGate>{() => <Economy />}</AdminGate>;
}
