import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels, useEconomyUser, useEquip, usePurchase, useRuleText, useWear } from '@/features/rewards';
import { bestRule, coinRule, usableIn, type EconomyItem } from '@/features/rewards/public';
import { Badge, Button, Notice, ProgressBar, Sheet, Text } from '@/shared/components';

import { SHOPS } from './catalog';
import { SkinArt, tileGround } from './SkinArt';
import { valueOf } from './shelf';
import { VictoryEffect } from './VictoryEffect';
import { victoryShow } from './victory';

const TONE = { common: 'neutral', rare: 'info', epic: 'primary', legendary: 'warning' } as const;

/** Title and line of a counter: the game's own, else the one every game has. */
export function useCounter(): (gameId: string, slot: string) => { title: string; hint: string } {
  const t = useT();
  const labels = useEconomyLabels();
  return (gameId, slot) => {
    if (SHOPS[gameId]?.slots.some((s) => s.slot === slot)) {
      const key = `${gameId}_${slot}` as 'chess_board';
      return { title: t(`gameShop.slots.${key}.title`), hint: t(`gameShop.slots.${key}.hint`) };
    }
    if (slot === 'victory' || slot === 'title' || slot === 'badge' || slot === 'vehicle' || slot === 'paint' || slot === 'collection') return { title: t(`gameShop.slots.${slot}.title`), hint: t(`gameShop.slots.${slot}.hint`) };
    return { title: labels.slot(slot), hint: '' };
  };
}

/** One item large: what it is, how to get it, and the one thing to do with it now. The server decides about price, level and owner. */
export function ItemSheet({ item, level, coins, onClose }: { item: EconomyItem | null; level: number; coins: number; onClose: () => void }) {
  const labels = useEconomyLabels();
  return (
    <Sheet visible={item !== null} title={item ? labels.item(item.id) : ''} onClose={onClose}>
      {item ? <Body key={item.id} item={item} level={level} coins={coins} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Body({ item, level, coins, onClose }: { item: EconomyItem; level: number; coins: number; onClose: () => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { width: page } = useWindowDimensions();
  const labels = useEconomyLabels();
  const ruleText = useRuleText();
  const counter = useCounter()(item.gameId, item.slot);
  const { live } = useEconomyUser();
  const buy = usePurchase();
  const equip = useEquip();
  const { wear, takeOff, busy } = useWear(item.gameId);
  const [note, setNote] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [run, setRun] = useState(0);
  const value = valueOf(item);
  const show = item.slot === 'victory' ? victoryShow(item.gameId, value) : null;
  const width = Math.min(page - 40, 420);
  const name = labels.item(item.id);
  const coin = item.listed ? coinRule(item) : null;
  const rule = bestRule(item);
  const garage = item.slot === 'vehicle' || item.slot === 'paint';
  const profile = item.globalSlot !== null && usableIn(item, 'profile');
  const short = coin ? coin.price - coins : 0;

  const purchase = async () => {
    setNote(null);
    try {
      await buy.mutateAsync(item.id);
      setNote({ tone: 'success', message: t('gameShop.bought', { item: name }) });
    } catch (e) {
      setNote({ tone: 'error', message: e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry') });
    }
  };
  const put = async (on: boolean) => {
    setNote(null);
    const done = on ? await wear(item.slot, value) : await takeOff(item.slot);
    if (!done) setNote({ tone: 'error', message: t('gameShop.wearRefused') });
    else if (on) setNote({ tone: 'success', message: t('gameShop.worn', { item: name }) });
  };
  const showOnProfile = async () => {
    setNote(null);
    try {
      await equip.mutateAsync({ itemId: item.id, scope: 'global' });
      setNote({ tone: 'success', message: t('gameShop.worn', { item: name }) });
    } catch (e) {
      setNote({ tone: 'error', message: e instanceof Error ? e.message : t('gameShop.wearRefused') });
    }
  };

  return (
    <View style={{ gap: 14, paddingBottom: 16 }}>
      <LinearGradient colors={tileGround(item.rarity)} style={{ alignSelf: 'center', width, height: width * 0.75, borderRadius: radius.xl, overflow: 'hidden' }}>
        <SkinArt gameId={item.gameId} slot={item.slot} value={value} rarity={item.rarity} width={width} />
        {show && run > 0 ? <VictoryEffect show={show} run={run} /> : null}
      </LinearGradient>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Badge label={labels.rarity(item.rarity)} tone={TONE[item.rarity]} />
        <Badge label={counter.title} tone="neutral" />
        {item.equipped ? <Badge label={t('gameShop.wearing')} tone="live" /> : item.owned ? <Badge label={t('gameShop.owned')} tone="live" /> : null}
      </View>
      {counter.hint ? <Text variant="body" tone="secondary">{counter.hint}</Text> : null}
      {!item.owned && rule && rule.kind !== 'coin' ? (
        <View style={{ gap: 6 }}>
          <Text variant="bodyStrong">{ruleText(rule, labels.scope(item.gameId))}</Text>
          {rule.goal > 1 ? <ProgressBar value={rule.current / rule.goal} height={9} /> : null}
        </View>
      ) : null}
      {!item.owned && coin && level < coin.minLevel ? <Text variant="bodyStrong">{t('gameShop.needsLevelLong', { level: coin.minLevel })}</Text> : null}
      {note ? <Notice tone={note.tone} message={note.message} /> : null}
      {show ? <Button label={t('gameShop.watch')} icon="play" variant="secondary" onPress={() => setRun((n) => n + 1)} /> : null}
      {!live ? (
        <>
          <Text variant="caption" tone="secondary">{t('gameShop.signIn')}</Text>
          <Button label={t('gameShop.signInButton')} icon="login" onPress={() => { onClose(); router.push(ROUTES.login); }} />
        </>
      ) : item.owned ? (
        <>
          {garage ? <Button label={t('gameShop.garage')} icon="car" onPress={() => { onClose(); router.push(ROUTES.gameSolo('racing')); }} />
            : profile ? <Button label={t('gameShop.onProfile')} icon="profile" loading={equip.isPending} onPress={() => void showOnProfile()} />
              : item.slot === 'collection' ? null
                : item.equipped ? <Button label={t('gameShop.takeOff')} variant="secondary" loading={busy} onPress={() => void put(false)} />
                  : <Button label={t('gameShop.wear')} icon="check" loading={busy} onPress={() => void put(true)} />}
        </>
      ) : coin && level >= coin.minLevel ? (
        short > 0 ? <Button label={t('gameShop.missing', { coins: formatNumber(short) })} icon="lock" disabled onPress={() => {}} />
          : <Button label={t('gameShop.buy', { coins: formatNumber(coin.price) })} icon="coin" loading={buy.isPending} onPress={() => void purchase()} />
      ) : null}
      <Text variant="caption" style={{ color: colors.textMuted, textAlign: 'center' }}>{t('gameShop.onlyLooks')}</Text>
    </View>
  );
}
