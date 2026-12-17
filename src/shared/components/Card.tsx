import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Use the well colour (for cards nested on a surface). Wells carry no border or shadow. */
  elevated?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Card: radius 20, hairline border, soft shadow. The shadow lives on an outer view and the
 * clipping on an inner one (iOS drops a shadow when the same view clips its children).
 */
const createStyles = (t: Theme) => ({
  shadow: { borderRadius: t.radius.xl, backgroundColor: t.colors.surface, ...t.shadow.card },
  clip: {
    borderRadius: t.radius.xl,
    borderWidth: 1,
    borderColor: t.colors.border,
    overflow: 'hidden' as const,
    flexGrow: 1,
  },
  well: { backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.lg },
  wellClip: { borderRadius: t.radius.lg, overflow: 'hidden' as const, flexGrow: 1 },
  padded: { padding: t.spacing.lg },
  pressed: { opacity: 0.88 },
});

/** Style keys that lay out the card's content: they go to the inner view (the children's parent). Everything else sizes the card itself. */
const CONTENT_KEYS = new Set(['gap', 'rowGap', 'columnGap', 'flexDirection', 'alignItems', 'justifyContent', 'flexWrap', 'alignContent', 'padding', 'paddingHorizontal', 'paddingVertical', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']);

function splitStyle(style: StyleProp<ViewStyle>): { outer: ViewStyle; content: ViewStyle } {
  const flat = StyleSheet.flatten(style) ?? {};
  const outer: Record<string, unknown> = {};
  const content: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) (CONTENT_KEYS.has(key) ? content : outer)[key] = value;
  return { outer: outer as ViewStyle, content: content as ViewStyle };
}

export function Card({ children, onPress, elevated, padded = true, style, accessibilityLabel }: CardProps) {
  const styles = useStyles(createStyles);
  const parts = splitStyle(style);
  const inner = elevated ? [styles.wellClip, padded && styles.padded, parts.content] : [styles.clip, padded && styles.padded, parts.content];
  const outer = [elevated ? styles.well : styles.shadow, parts.outer];
  if (!onPress) {
    return (
      <View style={outer}>
        <View style={inner}>{children}</View>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [outer, pressed && styles.pressed]}
    >
      <View style={inner}>{children}</View>
    </Pressable>
  );
}
