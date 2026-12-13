import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Chip, EmptyState, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { ItemCard } from '../components/ItemCard';
import { useEconomyLabels } from '../components/economyLabels';
import { bySlot } from '../engine/economy';
import { useEconomyUser, useEquip, usePurchase, useScopeItems, useUnequip } from '../hooks/useEconomy';
import type { EconomyItem } from '../types/economy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  chips: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingVertical: t.spacing.xs },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
});

type Filter = 'all' | 'owned' | 'store' | 'locked';

/**
 * The items of one game (or the global ones): inventory, store and garage in one screen. Everything is the server's state
 * (economy_items); buying and equipping go through store_purchase / inventory_equip, which check ownership, level and coins.
 */
export function GameItemsScreen({ scope }: { scope: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const q = useScopeItems(scope);
  const buy = usePurchase();
  const equip = useEquip();
  const unequip = useUnequip();
  const [filter, setFilter] = useState<Filter>('all');
  const [slot, setSlot] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const data = q.data;
  const slots = useMemo(() => (data ? [...bySlot(data.items).keys()] : []), [data]);
  const shown: EconomyItem[] = useMemo(() => {
    if (!data) return [];
    return data.items.filter((i) => {
      if (slot && i.slot !== slot) return false;
      if (filter === 'owned') return i.owned;
      if (filter === 'store') return !i.owned && i.listed;
      if (filter === 'locked') return !i.owned;
      return true;
    });
  }, [data, filter, slot]);

  const run = async (id: string, fn: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: 'success', message: success });
    } catch (e) {
      setNotice({ tone: 'error', message: e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry') });
    } finally {
      setBusyId(null);
    }
  };

  const title = scope === 'racing' ? t('rewards.economy.garage') : t('rewards.economy.itemsOf', { game: labels.scope(scope) });

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError || !data) return <Screen><ErrorState message={q.error?.message} onRetry={() => void q.refetch()} /></Screen>;

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={styles.gap}>
        <Text variant="title">{title}</Text>
        <View style={styles.row}>
          <Badge label={t('rewards.economy.levelValue', { level: data.level })} tone="primary" icon="trending-up-outline" />
          <Badge label={t('rewards.rewardsSection.coins', { coins: formatNumber(data.coins) })} tone="warning" icon="cash-outline" />
        </View>
        <Text variant="caption" tone="secondary">{scope === 'racing' ? t('rewards.economy.garageHint') : t('rewards.economy.itemsHint')}</Text>
        {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {(['all', 'owned', 'store', 'locked'] as const).map((f) => <Chip key={f} label={t(`rewards.economy.filter.${f}`)} selected={filter === f} onPress={() => setFilter(f)} />)}
        </ScrollView>
        {slots.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label={t('rewards.economy.filter.every')} selected={slot === null} onPress={() => setSlot(null)} />
            {slots.map((s) => <Chip key={s} label={labels.slot(s)} selected={slot === s} onPress={() => setSlot(s)} />)}
          </ScrollView>
        ) : null}
        {shown.length === 0 ? (
          <EmptyState icon="cube-outline" title={t('rewards.economy.noItems')} description={t('rewards.economy.noItemsHint')} />
        ) : (
          shown.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              level={data.level}
              coins={data.coins}
              busy={busyId === item.id}
              onBuy={(id) => void run(id, () => buy.mutateAsync(id), t('rewards.economy.bought', { item: labels.item(id) }))}
              onEquip={(id, sc) => void run(id, () => equip.mutateAsync({ itemId: id, scope: sc }), t('rewards.economy.equippedDone', { item: labels.item(id) }))}
              onUnequip={(sc, sl) => void run(item.id, () => unequip.mutateAsync({ scope: sc, slot: sl }), t('rewards.economy.unequippedDone'))}
            />
          ))
        )}
      </View>
    </Screen>
  );
}
