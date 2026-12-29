import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  key: { alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, borderBottomWidth: 6 },
  pair: { flexDirection: 'row' as const, gap: 8 },
  label: { fontSize: 13, lineHeight: 16 },
  ring: { position: 'absolute' as const, left: 0, bottom: 0, top: 0, borderRightWidth: 3, borderRightColor: t.colors.warning, backgroundColor: withAlpha(t.colors.warning, 0.38) },
});

function Key({ icon, label, w, h, down, color, ink, fill, children }: { icon: IconName; label?: string; w: number; h: number; down: boolean; color: string; ink: string; fill?: number; children?: ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.key, { width: w, height: h, borderRadius: Math.min(w, h) * 0.34, backgroundColor: color, borderColor: withAlpha('#000000', 0.28), overflow: 'hidden', transform: [{ translateY: down ? 4 : 0 }], borderBottomWidth: down ? 2 : 6, marginBottom: down ? 4 : 0 }]}>
      {fill !== undefined ? <View style={[styles.ring, { width: `${Math.round(fill * 100)}%` }]} /> : null}
      <Icon name={icon} size={Math.round(Math.min(w, h) * (label ? 0.4 : 0.5))} color={ink} />
      {label ? <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit style={[styles.label, w < 58 ? { fontSize: 11, lineHeight: 14 } : null, { color: ink }]}>{label}</Text> : null}
      {children}
    </View>
  );
}

/** A big button of a game of reflexes: it counts from the first touch until the finger goes, also while another finger holds something else. */
export function HoldButton({ icon, label, name, size, onChange, color, ink, fill, dim }: { icon: IconName; label?: string; name: string; size: { w: number; h: number }; onChange(down: boolean): void; color?: string; ink?: string; /** 0..1 fills up from the left. */ fill?: number; dim?: boolean }) {
  const { colors } = useTheme();
  const [down, setDown] = useState(false);
  const cb = useRef(onChange);
  cb.current = onChange;
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false, onBegin: () => { setDown(true); cb.current(true); }, onFinalize: () => { setDown(false); cb.current(false); } });
  return (
    <GestureDetector gesture={pan}>
      <View accessibilityRole="button" accessibilityLabel={name} style={{ opacity: dim ? 0.85 : 1 }}>
        <Key icon={icon} label={label} w={size.w} h={size.h} down={down} color={color ?? colors.primary} ink={ink ?? colors.onPrimary} fill={fill} />
      </View>
    </GestureDetector>
  );
}

/** Left and right under one thumb: sliding from one arrow to the other changes the direction without lifting the finger. */
export function SteerButtons({ size, onChange, names }: { size: { w: number; h: number }; onChange(dir: -1 | 0 | 1): void; names: string }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [dir, setDir] = useState<-1 | 0 | 1>(0);
  const cb = useRef(onChange);
  cb.current = onChange;
  const set = (d: -1 | 0 | 1) => { setDir(d); cb.current(d); };
  const at = (x: number) => set(x < size.w + 4 ? -1 : 1);
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false, onBegin: (e) => at(e.x), onUpdate: (e) => at(e.x), onFinalize: () => set(0) });
  return (
    <GestureDetector gesture={pan}>
      <View style={styles.pair} accessibilityRole="adjustable" accessibilityLabel={names}>
        <Key icon="chevron-back" w={size.w} h={size.h} down={dir === -1} color={colors.surfaceRaised} ink={colors.text} />
        <Key icon="chevron-forward" w={size.w} h={size.h} down={dir === 1} color={colors.surfaceRaised} ink={colors.text} />
      </View>
    </GestureDetector>
  );
}
