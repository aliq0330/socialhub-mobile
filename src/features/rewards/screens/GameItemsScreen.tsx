import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';

import { FRAME_ART } from '@/core/frames';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Avatar, Badge, Button, Chip, EmptyState, ErrorState, LoadingState, Notice, Screen, Sheet } from '@/shared/components';

import { ItemCard } from '../components/ItemCard';
import { RewardGrid, RewardTile } from '../components/RewardGrid';
import { useEconomyLabels } from '../components/economyLabels';
import { itemLook } from '../components/itemLook';
import { canBuy, coinRule } from '../engine/economy';
import { useEconomyMe, useEconomyUser, useEquip, usePurchase, useScopeItems, useUnequip } from '../hooks/useEconomy';
import type { EconomyItem } from '../types/economy';

type Filter = 'all' | 'owned' | 'store' | 'locked';

/**
 * The store: the items of one game (or the general ones) as tiles; buying, equipping and the rules behind a tile. Everything is
 * the server's state (economy_items); store_purchase / inventory_equip check ownership, level and coins.
 */
export function GameItemsScreen({ scope: initial }: { scope: string }) {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const profile = useMyProfile().data;
  const [scope, setScope] = useState(initial);
  const q = useScopeItems(scope);
  const buy = usePurchase();
  const equip = useEquip();
  const unequip = useUnequip();
  const [filter, setFilter] = useState<Filter>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  const data = q.data;
  const name = profile?.displayName || profile?.username || '';
  const framed = (id: string, size: number) => (FRAME_ART[id] ? <Avatar name={name} uri={profile?.avatarUrl} userId={profile?.id} frame={id} size={size} /> : undefined);
  const scopes = [...new Set([...(me.data?.games ?? []), 'global', initial])].sort((a, b) => Number(b === 'global') - Number(a === 'global'));
  const shown: EconomyItem[] = (data?.items ?? []).filter((i) => (filter === 'owned' ? i.owned : filter === 'store' ? !i.owned && i.listed : filter === 'locked' ? !i.owned : true));
  const open = data?.items.find((i) => i.id === openId) ?? null;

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
  const purchase = (id: string) => void run(id, () => buy.mutateAsync(id), t('rewards.economy.bought', { item: labels.item(id) }));

  /** The one button of a tile: buy it when that can happen right now, otherwise say why not and open the item. */
  const action = (item: EconomyItem): { label: string; primary: boolean; run: () => void } => {
    const look = () => setOpenId(item.id);
    if (item.owned) return { label: t('rewards.economy.have'), primary: false, run: look };
    const rule = coinRule(item);
    if (item.listed && rule && data) {
      const can = canBuy(item, data.level, data.coins);
      if (can === 'level') return { label: t('rewards.economy.levelValue', { level: rule.minLevel }), primary: false, run: look };
      return { label: t('rewards.rewardsSection.coins', { coins: formatNumber(rule.price) }), primary: can === 'ok', run: can === 'ok' ? () => purchase(item.id) : look };
    }
    const level = item.rules.find((r) => r.kind === 'level' && !r.met)?.level;
    if (level) return { label: t('rewards.economy.levelValue', { level }), primary: false, run: look };
    return { label: t('rewards.economy.locked'), primary: false, run: look };
  };

  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen options={{ headerRight: () => (data ? <Badge label={t('rewards.rewardsSection.coins', { coins: formatNumber(data.coins) })} tone="primary" /> : null) }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {scopes.map((s) => <Chip key={s} label={s === 'global' ? t('rewards.leaderboard.global') : labels.scope(s)} selected={scope === s} onPress={() => { setScope(s); setNotice(null); }} />)}
      </ScrollView>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      {q.isPending ? <LoadingState layout="list" count={4} /> : null}
      {q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {data && shown.length === 0 ? <EmptyState icon="cube-outline" title={t('rewards.economy.noItems')} description={t('rewards.economy.noItemsHint')} /> : null}
      <RewardGrid>
        {shown.map((item) => {
          const look = itemLook(item.slot, item.category);
          const a = action(item);
          return (
            <RewardTile key={item.id} name={labels.item(item.id)} icon={look.icon} color={FRAME_ART[item.id] ? colors.covers.locked : colors.covers[look.cover]} picture={framed(item.id, 84)} action={a.label} primary={a.primary} busy={busyId === item.id} onAction={a.run} onPress={() => setOpenId(item.id)} />
          );
        })}
      </RewardGrid>
      {data ? <Button label={t('rewards.economy.filterTitle')} icon="sliders" variant="ghost" compact onPress={() => setFilterOpen(true)} /> : null}

      <Sheet visible={filterOpen} title={t('rewards.economy.filterTitle')} onClose={() => setFilterOpen(false)}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {(['all', 'owned', 'store', 'locked'] as const).map((f) => <Chip key={f} label={t(`rewards.economy.filter.${f}`)} selected={filter === f} onPress={() => { setFilter(f); setFilterOpen(false); }} />)}
        </ScrollView>
      </Sheet>
      <Sheet visible={open !== null} title={open ? labels.item(open.id) : ''} onClose={() => setOpenId(null)}>
        {open && FRAME_ART[open.id] ? <View style={{ alignItems: 'center', paddingVertical: 22 }}>{framed(open.id, 140)}</View> : null}
        {open && data ? (
          <ItemCard
            item={open}
            level={data.level}
            coins={data.coins}
            busy={busyId === open.id}
            onBuy={purchase}
            onEquip={(id, sc) => void run(id, () => equip.mutateAsync({ itemId: id, scope: sc }), t('rewards.economy.equippedDone', { item: labels.item(id) }))}
            onUnequip={(sc, sl) => void run(open.id, () => unequip.mutateAsync({ scope: sc, slot: sl }), t('rewards.economy.unequippedDone'))}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
