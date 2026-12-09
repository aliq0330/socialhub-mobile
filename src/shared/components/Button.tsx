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
}

const createStyles = (t: Theme) => ({
  base: {
    minHeight: t.layout.minTouchTarget,
    paddingHorizontal: t.spacing.xl,
    borderRadius: t.radius.pill,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: t.spacing.sm,
  },
  compact: { minHeight: 36, paddingHorizontal: t.spacing.lg },
  fullWidth: { alignSelf: 'stretch' as const },
  primary: { backgroundColor: t.colors.primary },
  secondary: { backgroundColor: t.colors.surfaceSecondary, borderWidth: 1, borderColor: t.colors.border },
  ghost: { backgroundColor: 'transparent' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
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
}: ButtonProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const contentColor = variant === 'primary' ? colors.onPrimary : variant === 'ghost' ? colors.primary : colors.text;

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
          {icon ? <Icon name={icon} size={18} color={contentColor} /> : null}
          <Text variant="bodyStrong" style={{ color: contentColor }}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
