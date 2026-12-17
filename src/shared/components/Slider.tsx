import { useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/core/theme';

interface SliderProps {
  /** -1..1 when `centered`, otherwise 0..1. */
  value: number;
  onChange: (value: number) => void;
  centered?: boolean;
  accessibilityLabel?: string;
}

const THUMB = 22;

/** Rail + brass fill + 22 px thumb. `centered` sliders fill from the middle tick (face shape controls). */
export function Slider({ value, onChange, centered, accessibilityLabel }: SliderProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const cb = useRef(onChange);
  cb.current = onChange;
  const centeredRef = useRef(!!centered);
  centeredRef.current = !!centered;

  const setFrom = (x: number) => {
    const w = widthRef.current - THUMB;
    if (w <= 0) return;
    const t = Math.min(1, Math.max(0, (x - THUMB / 2) / w));
    cb.current(centeredRef.current ? t * 2 - 1 : t);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => setFrom(e.nativeEvent.locationX),
      onPanResponderMove: (e) => setFrom(e.nativeEvent.locationX),
    }),
  ).current;

  const t = centered ? (value + 1) / 2 : value;
  const track = Math.max(0, width - THUMB);
  const x = THUMB / 2 + t * track;
  const mid = THUMB / 2 + 0.5 * track;
  const from = centered ? Math.min(x, mid) : THUMB / 2;
  const to = centered ? Math.max(x, mid) : x;
  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
    setWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      {...pan.panHandlers}
      onLayout={onLayout}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(t * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const step = centered ? 0.1 : 0.05;
        const next = (e.nativeEvent.actionName === 'increment' ? 1 : -1) * step + value;
        onChange(Math.min(centered ? 1 : 1, Math.max(centered ? -1 : 0, next)));
      }}
      style={{ height: 44, justifyContent: 'center' }}
    >
      <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
      <View style={{ position: 'absolute', left: from, width: Math.max(0, to - from), height: 4, borderRadius: 2, backgroundColor: colors.primary }} />
      {centered ? <View style={{ position: 'absolute', left: mid - 1, width: 2, height: 12, borderRadius: 1, backgroundColor: colors.borderStrong }} /> : null}
      <View
        style={{
          position: 'absolute',
          left: x - THUMB / 2,
          width: THUMB,
          height: THUMB,
          borderRadius: THUMB / 2,
          backgroundColor: colors.knob,
          borderWidth: 2,
          borderColor: colors.primary,
        }}
      />
    </View>
  );
}
