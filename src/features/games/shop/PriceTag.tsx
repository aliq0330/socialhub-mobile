import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { Coins } from './Coins';
import { leftOf, percentOff, type Price } from './shelf';

/** A price; with today's deal the old one stands crossed out beside it. */
export function PriceTag({ price, size = 16, color, faint }: { price: Price; size?: number; color: string; faint: string }) {
  const t = useT();
  return (
    <View accessible accessibilityLabel={price.deal ? t('gameShop.nowLabel', { full: formatNumber(price.full), coins: formatNumber(price.now) }) : t('rewards.rewardsSection.coins', { coins: formatNumber(price.now) })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Coins value={price.now} size={size} color={color} />
      {price.now < price.full ? <Text variant="captionStrong" style={{ color: faint, textDecorationLine: 'line-through', fontSize: size * 0.72, lineHeight: size * 1.1, fontVariant: ['tabular-nums'] }}>{formatNumber(price.full)}</Text> : null}
    </View>
  );
}

/** "-25 %" in a small seal. */
export function OffSeal({ full, now }: { full: number; now: number }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={{ height: 24, borderRadius: 12, paddingHorizontal: 9, justifyContent: 'center', backgroundColor: colors.danger }}>
      <Text variant="captionStrong" style={{ color: colors.background, fontSize: 12, lineHeight: 16 }}>{t('gameShop.off', { percent: formatNumber(percentOff(full, now)) })}</Text>
    </View>
  );
}

/** How long an offer still stands, minute by minute; `onOver` once when it ends (the server has a new one then). */
export function EndsIn({ endsAt, color, onOver }: { endsAt: string; color: string; onOver: () => void }) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  const left = leftOf(endsAt, now);
  const over = left === null;
  useEffect(() => {
    if (over) { onOver(); return; }
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once when it ends
  }, [over]);
  if (!left) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name="time" size={14} color={color} />
      <Text variant="captionStrong" style={{ color, fontVariant: ['tabular-nums'] }}>{t('gameShop.endsIn', { hours: left.h, minutes: left.m })}</Text>
    </View>
  );
}
