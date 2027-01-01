import { router } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels, useEconomyUser, useMyBag, useRuleText } from '@/features/rewards';
import { bestRule, type EconomyItem } from '@/features/rewards/public';
import { Badge, Button, Icon, Notice, ProgressBar, Sheet, Text } from '@/shared/components';

import { SHOPS } from './catalog';
import { OffSeal, PriceTag } from './PriceTag';
import { Reveal } from './Reveal';
import { SkinArt } from './SkinArt';
import { triedOn, valueOf } from './shelf';
import { Studio } from './Studio';
import { useShopAction } from './useShopAction';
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

/** One item large: what it is, how to get it, the way to try it on in the game, and the one thing to do with it now. After buying it is unveiled here. */
export function ItemSheet({ item, level, coins, onBag, onClose }: { item: EconomyItem | null; level: number; coins: number; /** Shows the thing in the bag after buying it. */ onBag?: () => void; onClose: () => void }) {
  const labels = useEconomyLabels();
  return (
    <Sheet scroll visible={item !== null} title={item ? labels.item(item.id) : ''} onClose={onClose}>
      {item ? <Body key={item.id} item={item} level={level} coins={coins} onBag={onBag} onClose={onClose} /> : null}
    </Sheet>
  );
}

const CAME = ['purchase', 'level', 'wins', 'achievement', 'mission', 'event', 'collection', 'gift'] as const;

/** How a thing of mine came to me, and when. Things everybody starts with have no story. */
function Came({ item }: { item: EconomyItem }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const at = useMyBag().data?.items.find((i) => i.id === item.id)?.acquiredAt;
  const how = CAME.find((c) => c === item.source);
  if (!how) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface }}>
      <Icon name={how === 'purchase' ? 'coin' : 'gift'} size={20} tone="secondary" />
      <Text variant="bodyStrong" style={{ flex: 1 }}>{t(`gameShop.bag.came.${how}`)}</Text>
      {at ? <Text variant="caption" tone="secondary">{formatDate(at, 'medium')}</Text> : null}
    </View>
  );
}

function Body({ item, level, coins, onBag, onClose }: { item: EconomyItem; level: number; coins: number; onBag?: () => void; onClose: () => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { width: page } = useWindowDimensions();
  const labels = useEconomyLabels();
  const ruleText = useRuleText();
  const counter = useCounter()(item.gameId, item.slot);
  const { live } = useEconomyUser();
  const shop = useShopAction(item, level, coins, onClose);
  const [run, setRun] = useState(0);
  const value = valueOf(item);
  const show = item.slot === 'victory' ? victoryShow(item.gameId, value) : null;
  const width = Math.min(page - 40, 420);
  const name = labels.item(item.id);
  const rule = bestRule(item);
  const { price, action, note } = shop;
  const tryOn = triedOn(item.slot) ? () => { onClose(); router.push(ROUTES.gameShopTry(item.gameId, item.id)); } : undefined;

  if (shop.bought) {
    return (
      <View style={{ paddingBottom: 16 }}>
        <Reveal
          items={[item]} width={width} title={t('gameShop.bought', { item: name })} busy={shop.busy} onTry={tryOn} onBag={onBag} onClose={shop.settle}
          onWear={shop.canWear ? () => void shop.wear().then(shop.settle) : undefined}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: 14, paddingBottom: 16 }}>
      <Studio rarity={item.rarity} width={width} height={width * 0.75} radius={radius.xl} sheen style={{ alignSelf: 'center' }}>
        <SkinArt gameId={item.gameId} slot={item.slot} value={value} rarity={item.rarity} width={width - 4} />
        {show && run > 0 ? <VictoryEffect show={show} run={run} /> : null}
      </Studio>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        <Badge label={labels.rarity(item.rarity)} tone={TONE[item.rarity]} />
        <Badge label={counter.title} tone="neutral" />
        {item.equipped ? <Badge label={t('gameShop.wearing')} tone="live" /> : item.owned ? <Badge label={t('gameShop.owned')} tone="live" /> : null}
        {price ? <><View style={{ flex: 1 }} />{price.deal ? <OffSeal full={price.full} now={price.now} /> : null}<PriceTag price={price} size={19} color={colors.text} faint={colors.textSecondary} /></> : null}
      </View>
      {counter.hint ? <Text variant="body" tone="secondary">{counter.hint}</Text> : null}
      {item.owned ? <Came item={item} /> : null}
      {!item.owned && rule && rule.kind !== 'coin' ? (
        <View style={{ gap: 6 }}>
          <Text variant="bodyStrong">{ruleText(rule, labels.scope(item.gameId))}</Text>
          {rule.goal > 1 ? <ProgressBar value={rule.current / rule.goal} height={9} /> : null}
        </View>
      ) : null}
      {price && level < price.minLevel ? <Text variant="bodyStrong">{t('gameShop.needsLevelLong', { level: price.minLevel })}</Text> : null}
      {note ? <Notice tone={note.tone} message={note.message} /> : null}
      {!live ? <Text variant="caption" tone="secondary">{t('gameShop.signIn')}</Text> : null}
      {tryOn ? <Button label={t('gameShop.try')} icon="play" variant="secondary" onPress={tryOn} /> : null}
      {show ? <Button label={t('gameShop.watch')} icon="sparkles" variant="ghost" compact onPress={() => setRun((n) => n + 1)} /> : null}
      {action ? <Button label={action.label} icon={action.icon} variant={action.quiet ? 'secondary' : undefined} disabled={action.disabled} loading={action.loading} onPress={action.run} /> : null}
      <Text variant="caption" style={{ color: colors.textMuted, textAlign: 'center' }}>{t('gameShop.onlyLooks')}</Text>
    </View>
  );
}
