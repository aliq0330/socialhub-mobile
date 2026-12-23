import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Text } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { formatClock } from '../engine/sync';

import { freeChips } from './engine';
import { useChips, useFreeChips } from './useChips';

const clock = (ms: number): string => {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${formatClock(s % 3600).padStart(5, '0')}` : formatClock(s);
};

/** For somebody whose chips are running out: take the free ones, or see how long until the next. Nothing while there are enough. */
export function FreeChips({ gameId }: { gameId: string }) {
  const t = useT();
  const { colors } = useTheme();
  const chips = useChips(gameId);
  const free = useFreeChips(gameId);
  const [now, setNow] = useState(() => Date.now());
  const [taken, setTaken] = useState<number | null>(null);
  const me = chips.data ?? null;
  const state = me ? freeChips(me, now) : { state: 'none' as const };
  const waiting = state.state === 'wait';
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [waiting]);
  // The chips are there: say so once, for a moment.
  useEffect(() => {
    if (taken === null) return;
    const id = setTimeout(() => setTaken(null), 4000);
    return () => clearTimeout(id);
  }, [taken]);

  if (!me) return null;
  if (taken !== null) return <Text accessibilityLiveRegion="polite" variant="bodyStrong" tone="success">{t('chips.free.taken', { n: formatNumber(taken) })}</Text>;
  if (state.state === 'none') return null;
  const amount = formatNumber(me.free.amount);
  if (state.state === 'wait') {
    return (
      <View accessible accessibilityRole="timer" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('chips.free.again', { n: amount })}</Text>
        <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'], color: colors.text }}>{clock(state.wait)}</Text>
      </View>
    );
  }
  const take = async () => {
    tapFeedback('medium');
    if (await free.take()) {
      setNow(Date.now());
      setTaken(me.free.amount);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('chips.free.line', { n: amount })}</Text>
        <Button compact label={t('chips.free.take', { n: amount })} loading={free.busy} onPress={() => void take()} />
      </View>
      {free.error ? <Text variant="caption" tone="danger">{free.error}</Text> : null}
    </View>
  );
}
