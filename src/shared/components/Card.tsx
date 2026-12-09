import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Use the secondary surface colour (for cards nested on a surface). */
  elevated?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const createStyles = (t: Theme) => ({
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    overflow: 'hidden' as const,
  },
  elevated: { backgroundColor: t.colors.surfaceSecondary },
  padded: { padding: t.spacing.lg },
  pressed: { opacity: 0.85 },
});

export function Card({ children, onPress, elevated, padded = true, style, accessibilityLabel }: CardProps) {
  const styles = useStyles(createStyles);
  const base = [styles.card, elevated && styles.elevated, padded && styles.padded, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}
