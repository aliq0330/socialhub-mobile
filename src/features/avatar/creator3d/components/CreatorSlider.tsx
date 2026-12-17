import { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

const THUMB = 22;

const createStyles = (t: Theme) => ({
  root: { gap: 2 },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  label: { flex: 1 },
  hit: { height: 36, justifyContent: 'center' as const },
  track: { height: 4, borderRadius: 2, backgroundColor: t.colors.surfaceSecondary },
  fill: { position: 'absolute' as const, top: 16, height: 4, borderRadius: 2, backgroundColor: t.colors.primary },
  centre: { position: 'absolute' as const, top: 12, width: 2, height: 12, backgroundColor: t.colors.borderStrong },
  thumb: {
    position: 'absolute' as const,
    top: 7,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: t.colors.knob,
    borderWidth: 1,
    borderColor: t.colors.borderStrong,
    ...t.shadow.thumb,
  },
});

export interface CreatorSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Marks a neutral point on the track (0 for bipolar sliders). */
  centre?: number;
  step?: number;
  /** While dragging (live 3D update). */
  onChange: (value: number) => void;
  /** On release (one undo step). */
  onCommit: (value: number) => void;
  format?: (value: number) => string;
}

const defaultFormat = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`;

/**
 * Horizontal slider for the creator (the shared component library has none). The whole row is the touch target; a drag
 * moves the 3D model live and a release becomes one undo step. Accessible as an adjustable control (VoiceOver swipe up/down).
 */
export const CreatorSlider = memo(function CreatorSlider({ label, value, min, max, centre, step = 0.01, onChange, onCommit, format = defaultFormat }: CreatorSliderProps) {
  const styles = useStyles(createStyles);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? value;
  const live = useRef({ width, min, max, step, onChange, onCommit, start: 0, last: value });
  live.current = { ...live.current, width, min, max, step, onChange, onCommit };

  const pan = useMemo(() => {
    const at = (x: number) => {
      const s = live.current;
      const usable = Math.max(1, s.width - THUMB);
      const f = Math.min(1, Math.max(0, (x - THUMB / 2) / usable));
      const raw = s.min + f * (s.max - s.min);
      return Math.round(raw / s.step) * s.step;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const v = at(e.nativeEvent.locationX);
        live.current.start = e.nativeEvent.locationX;
        live.current.last = v;
        setDrag(v);
        live.current.onChange(v);
      },
      onPanResponderMove: (_e, g) => {
        const v = at(live.current.start + g.dx);
        if (v === live.current.last) return;
        live.current.last = v;
        setDrag(v);
        live.current.onChange(v);
      },
      onPanResponderRelease: () => {
        setDrag(null);
        live.current.onCommit(live.current.last);
      },
      onPanResponderTerminate: () => {
        setDrag(null);
        live.current.onCommit(live.current.last);
      },
    });
  }, []);

  const f = (shown - min) / (max - min || 1);
  const usable = Math.max(0, width - THUMB);
  const x = THUMB / 2 + f * usable;
  const c = centre === undefined ? min : centre;
  const cx = THUMB / 2 + ((c - min) / (max - min || 1)) * usable;
  const bump = (dir: 1 | -1) => {
    const v = Math.min(max, Math.max(min, Math.round((value + dir * (max - min) * 0.1) / step) * step));
    onCommit(v);
  };

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text variant="captionStrong" style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
          {format(shown)}
        </Text>
      </View>
      <View
        style={styles.hit}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: format(shown) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => bump(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        {...pan.panHandlers}
      >
        <View style={styles.track} />
        {width > 0 ? (
          <>
            <View style={[styles.fill, { left: Math.min(x, cx), width: Math.abs(x - cx) }]} />
            {centre !== undefined ? <View style={[styles.centre, { left: cx - 1 }]} /> : null}
            <View style={[styles.thumb, { left: x - THUMB / 2 }]} />
          </>
        ) : null}
      </View>
    </View>
  );
});
