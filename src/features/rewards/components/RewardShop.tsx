import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { PAINTS, paintCss } from '@/features/games/public';
import { Badge, Button, Notice, Text } from '@/shared/components';

import { unlockState } from '../engine/rewards';
import { useUnlockReward } from '../hooks/useRewards';
import type { RewardsSummary } from '../types';

const createStyles = (t: Theme) => ({
  list: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: t.layout.minTouchTarget },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: t.colors.border },
  body: { flex: 1, gap: t.spacing.xxs },
  action: { alignItems: 'flex-end' as const, flexShrink: 0, maxWidth: '45%' as const },
});

/**
 * The unlockable racing paints: owned, available (level reached and coins enough: one tap spends them on the server), or what is
 * still missing. The server checks level and coins again (rewards_unlock); a refusal is shown as it comes.
 */
export function RewardPaintShop({ summary }: { summary: RewardsSummary }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const unlock = useUnlockReward();
  const [done, setDone] = useState<string | null>(null);
  const paints = summary.items.filter((i) => i.kind === 'racing_paint');
  if (paints.length === 0) return null;
  return (
    <View style={styles.list}>
      {paints.map((item) => {
        const state = unlockState(item, summary.level, summary.coins, item.owned);
        const colour = PAINTS[item.ref];
        return (
          <View key={item.id} style={styles.row}>
            <View style={[styles.swatch, colour ? { backgroundColor: paintCss(colour) } : null]} />
            <View style={styles.body}>
              <Text variant="bodyStrong" numberOfLines={1}>{td(`rewards.items.${item.id}`)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>
                {t('rewards.shop.requirement', { level: item.levelRequired, coins: formatNumber(item.costCoins) })}
              </Text>
            </View>
            <View style={styles.action}>
              {state === 'owned' ? <Badge label={t('rewards.shop.owned')} tone="primary" icon="checkmark" /> : null}
              {state === 'needs_level' ? <Badge label={t('rewards.shop.needsLevel', { level: item.levelRequired })} icon="lock-closed" /> : null}
              {state === 'needs_coins' ? <Badge label={t('rewards.shop.needsCoins', { coins: formatNumber(item.costCoins - summary.coins) })} icon="lock-closed" /> : null}
              {state === 'available' ? (
                summary.demo ? (
                  <Badge label={t('rewards.shop.signIn')} icon="lock-closed" />
                ) : (
                  <Button
                    compact
                    label={t('rewards.shop.unlock')}
                    icon="lock-open-outline"
                    loading={unlock.isPending && unlock.variables === item.id}
                    disabled={unlock.isPending}
                    onPress={() => unlock.mutate(item.id, { onSuccess: () => setDone(item.id) })}
                  />
                )
              ) : null}
            </View>
          </View>
        );
      })}
      {unlock.isError ? <Notice tone="error" message={unlock.error.message} /> : null}
      {done && !unlock.isError ? <Notice tone="success" message={t('rewards.shop.unlocked', { item: td(`rewards.items.${done}`) })} /> : null}
    </View>
  );
}
