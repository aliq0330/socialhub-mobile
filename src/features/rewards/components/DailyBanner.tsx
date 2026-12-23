import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Rays, Sheet, Text } from '@/shared/components';

import { DailyLoginCard } from './DailyLoginCard';
import { useDailyLogin } from '../hooks/useEconomy';

/** The daily reward that waits to be taken, as a golden card with the chest; a tap opens the seven days. Nothing when it was taken already. */
export function DailyBanner() {
  const t = useT();
  const { colors } = useTheme();
  const d = useDailyLogin().data;
  const [open, setOpen] = useState(false);
  const gold = colors.medals[0];
  const today = d?.cycle.find((c) => c.dayIndex === d.nextDayIndex);
  // The sheet stays while it is open: taking the reward must not close it before the result was read.
  if (!d || (!d.claimable && !open)) return null;
  const line = today ? t('rewards.login.todayLine', { day: today.dayIndex, coins: formatNumber(today.coins) }) : '';
  return (
    <>
      {d.claimable ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('rewards.login.ready')}. ${line}`} onPress={() => setOpen(true)} style={({ pressed }) => ({ height: 118, paddingTop: 14, transform: pressed ? [{ translateY: 3 }] : [] })}>
          <View style={{ flex: 1, borderRadius: 28, overflow: 'hidden', borderBottomWidth: 7, borderBottomColor: gold.edge }}>
            <LinearGradient colors={[gold.top, gold.bottom]} style={{ flex: 1 }}>
              <Rays color={colors.onAccent} opacity={0.45} fade style={{ left: '35%', right: '-25%', top: -60, bottom: -60 }} />
              <LinearGradient colors={[withAlpha(colors.onAccent, 0.4), withAlpha(colors.onAccent, 0)]} style={{ height: 26 }} />
            </LinearGradient>
          </View>
          <Image source={ART.chest} accessibilityIgnoresInvertColors style={{ position: 'absolute', right: 10, top: -4, width: 122, height: 122 }} />
          <View style={{ position: 'absolute', left: 18, right: 134, top: 14, bottom: 7, justifyContent: 'center' }}>
            <Text variant="heading" numberOfLines={2} adjustsFontSizeToFit style={{ color: colors.onMedal, fontWeight: '800' }}>{t('rewards.login.ready')}</Text>
            <Text variant="captionStrong" style={{ color: colors.onMedal, marginTop: 2 }}>{line}</Text>
          </View>
        </Pressable>
      ) : null}
      <Sheet scroll visible={open} title={t('rewards.login.title')} onClose={() => setOpen(false)}>
        <DailyLoginCard />
      </Sheet>
    </>
  );
}
