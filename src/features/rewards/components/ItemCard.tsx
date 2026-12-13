import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, ProgressBar, Text } from '@/shared/components';

import { RARITY_TONE, useEconomyLabels } from './economyLabels';
import { bestRule, canBuy, coinRule, usableIn } from '../engine/economy';
import type { EconomyItem, UnlockRule } from '../types/economy';

const createStyles = (t: Theme) => ({
  card: { gap: t.spacing.sm },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  title: { flex: 1, gap: 2 },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
  actions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

/** One line saying how an item is obtained ("Reach racing level 5", "Win 10 games", "900 coins from level 8"). */
export function useRuleText() {
  const t = useT();
  const labels = useEconomyLabels();
  return (rule: UnlockRule, gameName: string): string => {
    switch (rule.kind) {
      case 'starter': return t('rewards.rule.starter');
      case 'level': return t('rewards.rule.level', { game: gameName, level: rule.level ?? 1 });
      case 'wins': return t('rewards.rule.wins', { game: gameName, wins: rule.wins ?? 1 });
      case 'achievement': return t('rewards.rule.achievement', { title: labels.achievementTitle(rule.ref ?? '') });
      case 'mission': return t('rewards.rule.mission', { title: labels.mission(rule.ref ?? '') });
      case 'event': return t('rewards.rule.event');
      case 'collection': return t('rewards.rule.collection', { count: rule.goal });
      case 'coin': return t('rewards.rule.coin', { coins: formatNumber(rule.price), level: rule.minLevel });
    }
  };
}

interface Props {
  item: EconomyItem;
  level: number;
  coins: number;
  busy: boolean;
  onBuy: (id: string) => void;
  onEquip: (id: string, scope: string | null) => void;
  onUnequip: (scope: string, slot: string) => void;
}

/** An item in the garage / inventory / store: rarity, how to get it, progress towards it, and the actions the server allows. */
export function ItemCard({ item, level, coins, busy, onBuy, onEquip, onUnequip }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const ruleText = useRuleText();
  const gameName = labels.scope(item.gameId);
  const rule = bestRule(item);
  const buy = canBuy(item, level, coins);
  const price = coinRule(item)?.price ?? 0;
  const profileOk = !!item.globalSlot && usableIn(item, 'profile');
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <View style={styles.title}>
          <Text variant="bodyStrong" numberOfLines={2}>{labels.item(item.id)}</Text>
          <Text variant="caption" tone="secondary">{labels.slot(item.slot)}</Text>
        </View>
        <View style={styles.badges}>
          <Badge label={labels.rarity(item.rarity)} tone={RARITY_TONE[item.rarity]} />
          {item.equipped ? <Badge label={t('rewards.economy.equipped')} tone="primary" icon="checkmark-circle" /> : item.owned ? <Badge label={t('rewards.economy.owned')} tone="neutral" icon="checkmark" /> : <Badge label={t('rewards.economy.locked')} tone="neutral" icon="lock-closed" />}
        </View>
      </View>
      <View style={styles.badges}>
        <Badge label={t(`rewards.usage.${item.usageScope}`)} tone="neutral" icon="layers-outline" />
        {item.contexts.length > 0 && item.usageScope !== 'game_only' ? <Badge label={item.contexts.map((c) => t(`rewards.contexts.${c}`)).join(' · ')} tone="neutral" /> : null}
      </View>
      {!item.owned && rule ? (
        <View style={{ gap: 4 }}>
          <Text variant="caption" tone="secondary">{ruleText(rule, gameName)}</Text>
          {rule.kind !== 'coin' && rule.kind !== 'event' && rule.goal > 1 ? <ProgressBar value={rule.current / rule.goal} height={6} /> : null}
        </View>
      ) : null}
      <View style={styles.actions}>
        {!item.owned && item.listed && coinRule(item) ? (
          <Button
            compact
            label={buy === 'level' ? t('rewards.shop.needsLevel', { level: coinRule(item)?.minLevel ?? 1 }) : t('rewards.economy.buy', { coins: formatNumber(price) })}
            icon="cash-outline"
            disabled={buy !== 'ok' || busy}
            loading={busy}
            onPress={() => onBuy(item.id)}
          />
        ) : null}
        {item.owned && !item.equipped ? <Button compact variant="secondary" label={t('rewards.economy.equip')} icon="checkmark" disabled={busy} onPress={() => onEquip(item.id, null)} /> : null}
        {item.owned && item.equipped ? <Button compact variant="ghost" label={t('rewards.economy.unequip')} disabled={busy} onPress={() => onUnequip(item.gameId, item.slot)} /> : null}
        {item.owned && profileOk ? <Button compact variant="ghost" label={t('rewards.economy.wearOnProfile')} icon="person-outline" disabled={busy} onPress={() => onEquip(item.id, 'global')} /> : null}
      </View>
    </Card>
  );
}
