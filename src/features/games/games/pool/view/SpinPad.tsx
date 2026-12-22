import { View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { BALL_INKS } from './balls';

export interface Tip { side: number; top: number }

const createStyles = (t: Theme) => ({
  box: { alignItems: 'center' as const, gap: 12, padding: 18, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.2), backgroundColor: withAlpha(t.colors.surface, 0.97) },
  row: { flexDirection: 'row' as const, gap: 10 },
});

/** A cue ball seen from behind, with the chalk mark where the tip will meet it. */
export function TipBall({ tip, size }: { tip: Tip; size: number }) {
  const { colors } = useTheme();
  const dot = size * 0.17;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: BALL_INKS[0], borderWidth: Math.max(1, size * 0.015), borderColor: withAlpha(colors.text, 0.5) }}>
      <View style={{ position: 'absolute', left: '50%', top: '8%', bottom: '8%', width: 1, backgroundColor: withAlpha(BALL_INKS[8], 0.18) }} />
      <View style={{ position: 'absolute', top: '50%', left: '8%', right: '8%', height: 1, backgroundColor: withAlpha(BALL_INKS[8], 0.18) }} />
      <View style={{ position: 'absolute', width: dot, height: dot, borderRadius: dot, backgroundColor: BALL_INKS[2], left: size * (0.5 + (tip.side / 100) * 0.36) - dot / 2, top: size * (0.5 - (tip.top / 100) * 0.36) - dot / 2 }} />
    </View>
  );
}

/** Where the tip meets the ball: above = follow, below = draw, left and right = side. */
export function SpinPad({ tip, onChange, onClose }: { tip: Tip; onChange: (t: Tip) => void; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const size = 190;
  const at = (x: number, y: number) => {
    let side = ((x / size - 0.5) / 0.36) * 100;
    let top = -((y / size - 0.5) / 0.36) * 100;
    const far = Math.hypot(side, top);
    if (far > 100) { side *= 100 / far; top *= 100 / far; }
    if (far < 9) { side = 0; top = 0; }
    onChange({ side: Math.trunc(side), top: Math.trunc(top) });
  };
  const pan = usePanGesture({ runOnJS: true, minDistance: 1, onUpdate: (e) => at(e.x, e.y) });
  const tap = useTapGesture({ runOnJS: true, onActivate: (e) => at(e.x, e.y) });
  const both = useSimultaneousGestures(pan, tap);
  const name = Math.abs(tip.side) < 12 && Math.abs(tip.top) < 12 ? 'plain' : Math.abs(tip.top) >= Math.abs(tip.side) ? (tip.top > 0 ? 'follow' : 'draw') : 'side';
  return (
    <View style={styles.box}>
      <Text variant="bodyStrong">{t('arcade.pool.spin')}</Text>
      <GestureHandlerRootView style={{ width: size, height: size }}>
        <GestureDetector gesture={both}>
          <View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={t('arcade.pool.spin')} accessibilityValue={{ text: t(`arcade.pool.tip.${name}`) }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => onChange({ side: 0, top: Math.min(90, Math.max(-90, tip.top + (e.nativeEvent.actionName === 'increment' ? 30 : -30))) })}>
            <TipBall tip={tip} size={size} />
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      <Text variant="caption" tone="secondary" style={{ textAlign: 'center', maxWidth: 220 }}>{t(`arcade.pool.tip.${name}`)}</Text>
      <View style={styles.row}>
        <Button compact variant="secondary" label={t('arcade.pool.centre')} onPress={() => onChange({ side: 0, top: 0 })} />
        <Button compact label={t('arcade.pool.done')} onPress={onClose} />
      </View>
    </View>
  );
}
