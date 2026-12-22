import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';

import { kindOf } from '../engine/engine';
import type { Layout } from '../engine/physics';

import { BALL_INKS, ballInk } from './balls';

/** Small balls in a row: still to pocket = in colour, already gone = an empty place. */
export function Tray({ balls, layout, align }: { balls: readonly number[]; layout: Layout; align: 'left' | 'right' | 'center' }) {
  const t = useT();
  const { colors } = useTheme();
  const left = balls.filter((b) => layout[b]).length;
  return (
    <View style={{ flex: 1, flexDirection: 'row', justifyContent: align === 'center' ? 'center' : align === 'left' ? 'flex-start' : 'flex-end', gap: 3 }} accessible accessibilityLabel={t('arcade.pool.ballsLeft', { n: left })}>
      {balls.map((b) => {
        const on = !!layout[b];
        const stripe = kindOf(b) === 'stripe';
        return (
          <View key={b} style={{ width: 15, height: 15, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: withAlpha(colors.text, on ? 0.55 : 0.22), backgroundColor: on ? (stripe ? BALL_INKS[0] : ballInk(b)) : 'transparent', justifyContent: 'center' }}>
            {on && stripe ? <View style={{ height: 6, backgroundColor: ballInk(b) }} /> : null}
          </View>
        );
      })}
    </View>
  );
}
