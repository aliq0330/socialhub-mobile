import { ActivityIndicator, Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** `primary` lime, `secondary` grey, `inverse` text-coloured, `ghost` plain accent text, `outline` hairline, `danger` red text. */
export type ButtonVariant = 'primary' | 'secondary' | 'inverse' | 'ghost' | 'outline' | 'danger';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** 44 high, for buttons in rows and cards. */
  compact?: boolean;
  /** Override the height (the big buttons at the foot of a screen are 60). */
  height?: number;
  /** Share the row equally with its neighbours. */
  flex?: boolean;
}

/** A pill: 56 high (44 compact), 15 px bold label. Flat colour, as in the design (no glass on buttons). */
export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, fullWidth, compact, height, flex }: ButtonProps) {
  const { colors, radius } = useTheme();
  const inactive = disabled || loading;
  const h = height ?? (compact ? 44 : 56);
  const bg = { primary: colors.primary, secondary: colors.surfaceSecondary, inverse: colors.inverse, ghost: 'transparent', outline: 'transparent', danger: colors.surface }[variant];
  const fg = { primary: colors.onPrimary, secondary: colors.text, inverse: colors.onInverse, ghost: colors.primaryInk, outline: colors.text, danger: colors.danger }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      accessibilityLabel={label}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: h,
          // A pill in the app's theme (28 on 56); a game look with sharper corners scales the same way.
          borderRadius: (radius.button * h) / 56,
          paddingHorizontal: compact ? 16 : 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: bg,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: colors.border,
          opacity: inactive ? 0.45 : pressed ? 0.86 : 1,
          transform: pressed ? [{ scale: 0.985 }] : [],
        },
        fullWidth && { alignSelf: 'stretch' },
        flex && { flex: 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <View style={{ flexShrink: 1 }}>
            <Text variant="bodyStrong" style={{ color: fg, fontSize: 15, fontWeight: '700', textAlign: 'center' }} numberOfLines={2}>
              {label}
            </Text>
          </View>
        </>
      )}
    </Pressable>
  );
}
