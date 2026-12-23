import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, formatRelative, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels } from '@/features/rewards';
import { Card, Icon, Sheet, Text } from '@/shared/components';

import { ChipCoin } from './ChipCoin';
import { FreeChips } from './FreeChips';
import type { ChipsMe } from './engine';
import { useChips } from './useChips';

/** My chips in one game: the balance, the free ones when they run out, and everything about them behind a tap. Nothing for a game without chips. */
export function ChipsCard({ gameId }: { gameId: string }) {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const me = useChips(gameId).data ?? null;
  const [open, setOpen] = useState(false);
  if (!me) return null;
  const name = labels.scope(gameId);
  return (
    <>
      <Card style={{ padding: 14, gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityHint={t('chips.open')} accessibilityLabel={`${t('chips.inGame', { game: name })}: ${t('chips.amount', { n: formatNumber(me.balance) })}`} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ChipCoin gameId={gameId} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ['tabular-nums'] }}>{t('chips.amount', { n: formatNumber(me.balance) })}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={2}>{me.onTable > 0 ? t('chips.onTable', { n: formatNumber(me.onTable) }) : t('chips.inGame', { game: name })}</Text>
          </View>
          <Icon name="info-circle" size={22} color={colors.textSecondary} />
        </Pressable>
        <FreeChips gameId={gameId} />
      </Card>
      <Sheet scroll visible={open} title={t('chips.inGame', { game: name })} onClose={() => setOpen(false)}>
        <ChipsAbout me={me} />
      </Sheet>
    </>
  );
}

function ChipsAbout({ me }: { me: ChipsMe }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const lines = [
    t('chips.sheet.about'), t('chips.sheet.pay'), t('chips.sheet.back'), t('chips.sheet.coins'),
    t('chips.sheet.free', { below: formatNumber(me.free.below), hours: formatNumber(me.free.hours), amount: formatNumber(me.free.amount) }),
  ];
  return (
    <View style={{ gap: 16, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.xl, backgroundColor: colors.surfaceSecondary }}>
        <ChipCoin gameId={me.gameId} size={64} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="display" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 34, lineHeight: 42, fontVariant: ['tabular-nums'] }}>{formatNumber(me.balance)}</Text>
          {me.onTable > 0 ? <Text variant="caption" tone="secondary">{t('chips.onTable', { n: formatNumber(me.onTable) })}</Text> : null}
        </View>
      </View>
      <FreeChips gameId={me.gameId} />
      <View style={{ gap: 10 }}>
        {lines.map((l) => (
          <View key={l} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, marginTop: 8, backgroundColor: colors.primaryInk }} />
            <Text variant="body" style={{ flex: 1 }}>{l}</Text>
          </View>
        ))}
      </View>
      {me.recent.length > 0 ? (
        <View style={{ gap: 2 }}>
          <Text variant="subheading">{t('chips.sheet.recent')}</Text>
          {me.recent.map((m) => (
            <View key={m.id} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 14 }}>{t(`chips.move.${m.kind}`)}</Text>
                <Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{formatRelative(m.at)}</Text>
              </View>
              <Text variant="bodyStrong" tone={m.delta > 0 ? 'success' : 'primary'} style={{ fontVariant: ['tabular-nums'] }}>{signed(m.delta)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** "+150", "−50" (a real minus sign), "0". */
export const signed = (n: number): string => (n > 0 ? `+${formatNumber(n)}` : n < 0 ? `−${formatNumber(-n)}` : formatNumber(0));
