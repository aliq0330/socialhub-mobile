import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { useT } from '@/core/i18n';

import { CreatorText, useCreatorColors } from './creatorUi';

const PX_PER_DEGREE = 1.6;
const STEP = 15;
const MARKS = Array.from({ length: 360 / STEP }, (_, i) => i * STEP);

/** One mark of the dial. The marks go round: each is drawn on the side of the needle that is nearer, and fades towards the edges. */
function Mark({ degrees, turn, width, label }: { degrees: number; turn: SharedValue<number>; width: number; label?: string }) {
  const c = useCreatorColors();
  const main = degrees % 90 === 0;
  const place = useAnimatedStyle(() => {
    const away = ((((degrees - turn.value + 180) % 360) + 360) % 360) - 180;
    const x = away * PX_PER_DEGREE;
    const edge = (width / 2 - Math.abs(x)) / Math.max(1, width * 0.26);
    return { transform: [{ translateX: x }], opacity: Math.min(1, Math.max(0, edge)) };
  });
  return (
    <Animated.View style={[styles.mark, place]}>
      {label ? (
        <CreatorText size={12} weight="600" color={c.text2} maxFontSizeMultiplier={1} numberOfLines={1} style={styles.label}>
          {label}
        </CreatorText>
      ) : null}
      <View style={{ position: 'absolute', bottom: 4, width: 2, height: main ? 18 : degrees % 45 === 0 ? 13 : 9, borderRadius: 1, backgroundColor: main ? c.text2 : c.tick }} />
    </Animated.View>
  );
}

/** The dial under the character: it shows which side is seen and turns the character when it is dragged. */
export function TurnDial({ turn, side, width, onTurnBy }: { turn: SharedValue<number>; side: 0 | 1 | 2 | 3; width: number; onTurnBy: (degrees: number) => void }) {
  const t = useT();
  const c = useCreatorColors();
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, onUpdate: (e) => onTurnBy(-e.changeX / PX_PER_DEGREE) });
  const sides = [t('avatarCreator.ui.viewFront'), t('avatarCreator.ui.viewLeft'), t('avatarCreator.ui.viewBack'), t('avatarCreator.ui.viewRight')];
  const middle = useMemo(() => ({ left: width / 2 }), [width]);
  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        style={{ width, height: 48, overflow: 'hidden' }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('avatarCreator.ui.turn')}
        accessibilityValue={{ text: sides[side] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onTurnBy(e.nativeEvent.actionName === 'increment' ? STEP : -STEP)}
      >
        <View style={[styles.middle, middle]}>
          {MARKS.map((d) => (
            <Mark key={d} degrees={d} turn={turn} width={width} label={d % 90 === 0 ? sides[d / 90] : undefined} />
          ))}
        </View>
        <View style={{ position: 'absolute', left: width / 2 - 1.5, bottom: 2, width: 3, height: 24, borderRadius: 2, backgroundColor: c.accentInk }} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  middle: { position: 'absolute', top: 0, width: 0, height: 48 },
  mark: { position: 'absolute', left: -40, width: 80, height: 48, alignItems: 'center' },
  label: { position: 'absolute', top: 2, width: 80, textAlign: 'center' },
});
