import { ActivityIndicator, Pressable, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  /** Override the height (e.g. 44 for a compact button that sits beside 44 pt icon buttons). */
  height?: number;
}

/** 50 high, radius 14. Compact: 36 high, radius 11. Primary = brass, secondary = well, ghost = outline. */
const createStyles = (t: Theme) => ({
  base: {
    minHeight: t.layout.controlHeight,
    paddingHorizontal: 22,
    borderRadius: t.radius.button,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: t.spacing.sm,
  },
  compact: { minHeight: 36, paddingHorizontal: 14, borderRadius: t.radius.buttonSmall },
  fullWidth: { alignSelf: 'stretch' as const },
  primary: { backgroundColor: t.colors.primary },
  secondary: { backgroundColor: t.colors.surfaceSecondary },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: t.colors.borderStrong },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.86, transform: [{ scale: 0.985 }] },
});

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  fullWidth,
  compact,
  height,
}: ButtonProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const contentColor = variant === 'primary' ? colors.onPrimary : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      accessibilityLabel={label}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        height ? { minHeight: height } : null,
        fullWidth && styles.fullWidth,
        styles[variant],
        inactive && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={contentColor} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Icon name={icon} size={compact ? 15 : 18} color={contentColor} /> : null}
          <Text variant="bodyStrong" style={{ color: contentColor, fontSize: compact ? 13 : 15, lineHeight: compact ? 18 : 22 }}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
