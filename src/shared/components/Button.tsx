import { ActivityIndicator, Pressable, View } from 'react-native';

import { liteGlass, useGlass, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';

import { GlassSurface } from './GlassSurface';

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
  /** Liquid Glass look (default). Pass `false` for a button that sits on top of a 3D view, where live blur is too costly. */
  glass?: boolean;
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
  glass: glassProp = true,
}: ButtonProps) {
  const styles = useStyles(createStyles);
  const { colors, isDark, radius } = useTheme();
  const inactive = disabled || loading;
  const contentColor = variant === 'primary' ? colors.onPrimary : colors.text;
  const { mode, intensity } = useGlass();
  const lite = glassProp ? liteGlass(mode, intensity, isDark) : null;
  // A real glass surface for full-size primary/secondary buttons (a screen holds a handful). Compact and ghost buttons sit in rows and lists
  // (dozens at once): they get the thin wash + edge only, like chips. Flat look / glass off: the old solid styles.
  const full = lite !== null && !compact && variant !== 'ghost';
  const minHeight = height ?? (compact ? 36 : undefined);
  const content = loading ? (
    <ActivityIndicator size="small" color={contentColor} />
  ) : (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {icon ? <Icon name={icon} size={compact ? 15 : 18} color={contentColor} /> : null}
      <Text variant="bodyStrong" style={{ color: contentColor, fontSize: compact ? 13 : 15, lineHeight: compact ? 18 : 22 }}>
        {label}
      </Text>
    </View>
  );

  if (full) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!inactive, busy: !!loading }}
        accessibilityLabel={label}
        disabled={inactive}
        onPress={onPress}
        style={({ pressed }) => [fullWidth && styles.fullWidth, inactive && styles.disabled, pressed && styles.pressed]}
      >
        <GlassSurface
          radius={radius.button}
          role="control"
          interactive
          tint={variant === 'primary' ? colors.primary : undefined}
          style={fullWidth ? styles.fullWidth : undefined}
          contentStyle={[styles.base, { minHeight: minHeight ?? styles.base.minHeight }]}
        >
          {content}
        </GlassSurface>
      </Pressable>
    );
  }

  const wash =
    lite && variant === 'primary'
      ? { backgroundColor: withAlpha(colors.primary, 0.9), borderWidth: 1, borderColor: withAlpha(colors.glassEdge, lite.edgeAlpha) }
      : lite && variant === 'ghost'
        ? { backgroundColor: withAlpha(colors.glassTint, lite.fillAlpha * 0.6) }
        : lite
          ? { backgroundColor: withAlpha(colors.glassTint, lite.fillAlpha), borderWidth: 1, borderColor: withAlpha(colors.glassEdge, lite.edgeAlpha) }
          : null;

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
        wash,
        inactive && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {content}
    </Pressable>
  );
}
