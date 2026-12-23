import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { GlassSurface, Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  tool: { width: 48, height: 46, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: 16 },
  on: { backgroundColor: t.colors.primary },
  off: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  tile: { width: 84, gap: 6, alignItems: 'center' as const },
  face: { width: 76, height: 68, borderRadius: 18, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary, overflow: 'hidden' as const, borderWidth: 2, borderColor: 'transparent' },
  faceOn: { borderColor: t.colors.primary },
  tileText: { fontSize: 11, lineHeight: 14, textAlign: 'center' as const, color: t.colors.text },
  row: { gap: 6, paddingHorizontal: 14, alignItems: 'flex-start' as const },
  caption: { color: t.colors.textSecondary, paddingHorizontal: 16 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 16, minHeight: 44 },
  lineText: { flex: 1, minWidth: 0 },
  step: { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
  value: { minWidth: 70, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
  vertical: { padding: 4, gap: 2, alignItems: 'center' as const },
  horizontal: { padding: 4, gap: 2, flexDirection: 'row' as const, alignItems: 'center' as const },
});

/** A small button inside a glass bar. */
export function GlassButton({ icon, label, text, on, disabled, danger, onPress, onLongPress }: { icon?: IconName; label: string; text?: string; on?: boolean; disabled?: boolean; danger?: boolean; onPress: () => void; onLongPress?: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const color = on ? colors.onPrimary : danger ? colors.danger : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on, disabled: !!disabled }} disabled={disabled} onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [styles.tool, on && styles.on, disabled && styles.off, pressed && styles.pressed]}>
      {icon ? <Icon name={icon} size={22} color={color} /> : null}
      {text ? (
        <Text variant="captionStrong" style={{ color }} numberOfLines={1}>
          {text}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function GlassBar({ children, vertical }: { children: ReactNode; vertical?: boolean }) {
  const styles = useStyles(createStyles);
  return (
    <GlassSurface role="bar" radius={22} floating contentStyle={vertical ? styles.vertical : styles.horizontal}>
      {children}
    </GlassSurface>
  );
}

/** Something to choose: a picture or a sign with its name. */
export function Tile({ label, on, icon, children, onPress }: { label: string; on?: boolean; icon?: IconName; children?: ReactNode; onPress: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={onPress} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View style={[styles.face, on && styles.faceOn]}>{children ?? (icon ? <Icon name={icon} size={26} /> : null)}</View>
      <Text numberOfLines={2} style={styles.tileText}>
        {label}
      </Text>
    </Pressable>
  );
}

export function TileRow({ children }: { children: ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Caption({ children }: { children: string }) {
  const styles = useStyles(createStyles);
  return (
    <Text variant="captionStrong" style={styles.caption}>
      {children}
    </Text>
  );
}

/** A name on the left, controls on the right. */
export function Line({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.line}>
      <Text variant="caption" style={styles.lineText} numberOfLines={2}>
        {label}
      </Text>
      {children}
    </View>
  );
}

/** Minus, the value, plus. A long press takes ten steps. */
export function Stepper({ label, text, onStep }: { label: string; text: string; onStep: (steps: number) => void }) {
  const styles = useStyles(createStyles);
  const button = (icon: IconName, by: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${by > 0 ? '+' : '−'}`} style={({ pressed }) => [styles.step, pressed && styles.pressed]} onPress={() => onStep(by)} onLongPress={() => onStep(by * 10)}>
      <Icon name={icon} size={18} />
    </Pressable>
  );
  return (
    <Line label={label}>
      {button('minus', -1)}
      <Text variant="bodyStrong" style={styles.value} numberOfLines={1}>
        {text}
      </Text>
      {button('plus', 1)}
    </Line>
  );
}
