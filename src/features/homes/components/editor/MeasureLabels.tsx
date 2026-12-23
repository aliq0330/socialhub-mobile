import { memo, useCallback, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import type { Label } from '../../editor/marks';
import { roomName } from '../../names';
import { useLengths } from './lengths';

export type PlacedLabel = Label & { px: number; py: number };
export interface MeasureHandle {
  show(labels: readonly PlacedLabel[]): void;
}

const WIDE = 110;

const createStyles = (t: Theme) => ({
  box: { position: 'absolute' as const, left: 0, top: 0, width: WIDE, alignItems: 'center' as const },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: t.colors.hud },
  main: { backgroundColor: t.colors.inverse },
  text: { color: t.colors.onHud, fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums' as const] },
  textMain: { color: t.colors.onInverse, fontWeight: '700' as const },
  name: { color: t.colors.onHud, fontSize: 12, lineHeight: 15, fontWeight: '700' as const },
});

type Said = Pick<Label, 'id' | 'unit' | 'value' | 'tone' | 'name'>;
/** Two values that read the same are the same. */
const shownAs = (l: Said): number => (l.unit === 'deg' ? Math.round(l.value) : Math.round(l.value * (l.unit === 'm2' ? 10 : 100)));

const Face = memo(function Face({ said: l }: { said: Said }) {
  const styles = useStyles(createStyles);
  const t = useT();
  useLanguage();
  const len = useLengths();
  return (
    <View style={[styles.pill, l.tone === 'main' && styles.main]}>
      {l.name ? (
        <Text style={styles.name} numberOfLines={1}>
          {roomName(l.name)}
        </Text>
      ) : null}
      <Text style={[styles.text, l.tone === 'main' && styles.textMain]} numberOfLines={1}>
        {l.unit === 'deg' ? t('homes.measure.deg', { n: Math.round(l.value) }) : l.unit === 'm2' ? len.area(l.value) : len.metres(l.value)}
      </Text>
    </View>
  );
});

/** Where a label stands follows the picture without passing through React. */
function Slot({ index, at, children }: { index: number; at: SharedValue<number[]>; children: ReactNode }) {
  const styles = useStyles(createStyles);
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: at.value[index * 2] ?? -999 }, { translateY: at.value[index * 2 + 1] ?? -999 }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.box, place]}>
      {children}
    </Animated.View>
  );
}

/** Lengths, areas and room names over the picture. */
function MeasureLabelsBase({ ref }: { ref: Ref<MeasureHandle> }) {
  const at = useSharedValue<number[]>([]);
  const [said, setSaid] = useState<Said[]>([]);
  const now = useRef<Said[]>([]);
  const show = useCallback(
    (labels: readonly PlacedLabel[]) => {
      const was = now.current;
      at.value = labels.flatMap((l) => [Math.round(l.px * 2) / 2 - WIDE / 2, Math.round(l.py * 2) / 2 - (l.tone === 'name' ? 18 : 10)]);
      if (was.length === labels.length && labels.every((l, i) => was[i]!.id === l.id && was[i]!.tone === l.tone && was[i]!.name === l.name && was[i]!.unit === l.unit && shownAs(was[i]!) === shownAs(l))) return;
      // a label that reads as before keeps its face
      now.current = labels.map((l, i) => (was[i] && was[i].id === l.id && was[i].tone === l.tone && was[i].name === l.name && was[i].unit === l.unit && shownAs(was[i]) === shownAs(l) ? was[i] : { id: l.id, unit: l.unit, value: l.value, tone: l.tone, name: l.name }));
      setSaid(now.current);
    },
    [at],
  );
  useImperativeHandle(ref, () => ({ show }), [show]);
  return (
    <>
      {said.map((l, i) => (
        <Slot key={i} index={i} at={at}>
          <Face said={l} />
        </Slot>
      ))}
    </>
  );
}
export const MeasureLabels = memo(MeasureLabelsBase);
