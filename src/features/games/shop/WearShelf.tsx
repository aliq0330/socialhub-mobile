import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels, useWear, useWorn } from '@/features/rewards';
import type { EconomyItem } from '@/features/rewards/public';
import { Icon, IconButton, Notice, Text } from '@/shared/components';

import { useCounter } from './ItemSheet';
import { SkinArt } from './SkinArt';
import { byRarity, triedOn, valueOf } from './shelf';
import { Studio } from './Studio';

/** Counters whose things are put on right here. Racing's cars and paints are chosen in its garage, titles and badges on the profile. */
export const wornHere = (slot: string): boolean => triedOn(slot) && slot !== 'vehicle' && slot !== 'paint';

/**
 * What I own for one place of a game (its board, its ball, …), the standard look first: a tap puts a thing on, a tap on the standard look
 * takes it off. `strip` lays them in one row that runs sideways (the sheet before a match), otherwise `width` holds three in a row.
 * Only for pages before a match (`useSyncWorn`).
 */
export function WearShelf({ gameId, slot, items, width, strip = false, onInfo }: { gameId: string; slot: string; items: readonly EconomyItem[]; width: number; strip?: boolean; onInfo?: (id: string) => void }) {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const counter = useCounter()(gameId, slot);
  const worn = useWorn(gameId)[slot];
  const { wear, takeOff, busy } = useWear(gameId);
  const [refused, setRefused] = useState(false);
  const here = wornHere(slot);
  const mine = items.filter((i) => i.slot === slot && i.owned).sort(byRarity);
  const size = Math.floor(strip ? 104 : (width - 20) / 3);
  if (mine.length === 0) return null;
  const run = async (go: () => Promise<boolean>) => { setRefused(false); setRefused(!(await go())); };
  const on = (i: EconomyItem) => (here ? worn === valueOf(i) : i.equipped);
  const frame = (chosen: boolean) => ({ width: size, borderRadius: 18, borderWidth: 3, borderColor: chosen ? colors.primary : 'transparent', overflow: 'hidden' as const });
  const seal = <View style={{ position: 'absolute', right: 5, top: 5, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color={colors.onPrimary} /></View>;
  const tiles = [
    here ? (
      <View key="standard" style={{ width: size, gap: 4 }}>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: !worn, selected: !worn }} accessibilityLabel={t('gameShop.standard')} disabled={busy || !worn} onPress={() => void run(() => takeOff(slot))} style={frame(!worn)}>
          <View style={{ height: (size - 6) * 0.78, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="ban" size={24} color={colors.textSecondary} /></View>
          {!worn ? seal : null}
        </Pressable>
        <Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ textAlign: 'center' }}>{t('gameShop.standard')}</Text>
      </View>
    ) : null,
    ...mine.map((i) => (
      <View key={i.id} style={{ width: size, gap: 4 }}>
        <Pressable
          accessibilityRole={here ? 'radio' : 'button'} accessibilityState={here ? { checked: on(i), selected: on(i) } : undefined} accessibilityLabel={t('gameShop.cardLabel', { name: labels.item(i.id), rarity: labels.rarity(i.rarity), state: on(i) ? t('gameShop.wearing') : t('gameShop.owned') })}
          disabled={here && busy} onPress={() => (here ? void run(() => (on(i) ? takeOff(slot) : wear(slot, valueOf(i)))) : onInfo?.(i.id))} style={frame(on(i))}
        >
          <Studio rarity={i.rarity} width={size - 6} height={(size - 6) * 0.78} radius={14}><SkinArt gameId={gameId} slot={slot} value={valueOf(i)} rarity={i.rarity} width={size - 9} /></Studio>
          {on(i) ? seal : null}
        </Pressable>
        <Text variant="captionStrong" numberOfLines={1} style={{ textAlign: 'center' }}>{labels.item(i.id)}</Text>
      </View>
    )),
  ];
  const chosen = mine.find(on);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: onInfo && here && chosen ? 44 : undefined }}>
        <Text variant="subheading" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{counter.title}</Text>
        {onInfo && here && chosen ? <IconButton icon="information-circle-outline" label={labels.item(chosen.id)} onPress={() => onInfo(chosen.id)} /> : null}
      </View>
      {refused ? <Notice tone="error" message={t('gameShop.wearRefused')} /> : null}
      <View accessibilityRole={here ? 'radiogroup' : undefined} accessibilityLabel={here ? counter.title : undefined} style={{ opacity: busy ? 0.7 : 1 }}>
        {strip ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{tiles}</ScrollView> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{tiles}</View>}
      </View>
    </View>
  );
}
