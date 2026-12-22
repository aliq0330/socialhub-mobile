import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useTheme, withAlpha } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** `primary` lime, `secondary` violet (the quiet surface inside a game's look), `inverse` text-coloured, `ghost` plain accent text, `outline` hairline, `danger` red text. */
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

/** A pill: 56 high (44 compact), 15 px bold label. Filled buttons are thick: light on the upper half, a darker lower edge that gives way when pressed. */
export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, fullWidth, compact, height, flex }: ButtonProps) {
  const { colors, radius } = useTheme();
  const inactive = disabled || loading;
  const h = height ?? (compact ? 44 : 56);
  const bg = { primary: colors.primary, secondary: colors.secondary, inverse: colors.inverse, ghost: 'transparent', outline: 'transparent', danger: colors.surface }[variant];
  const fg = { primary: colors.onPrimary, secondary: colors.onSecondary, inverse: colors.onInverse, ghost: colors.primaryInk, outline: colors.text, danger: colors.danger }[variant];
  const thick = variant === 'primary' || variant === 'secondary' || variant === 'inverse';
  const lip = thick ? (h >= 50 ? 5 : 4) : 0;
  // A pill in the app's theme (28 on 56); a game look with sharper corners scales the same way.
  const corner = (radius.button * h) / 56;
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
          borderRadius: corner,
          overflow: 'hidden',
          paddingHorizontal: compact ? 16 : 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: bg,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: colors.border,
          ...(thick ? { borderBottomWidth: pressed ? 2 : lip, borderBottomColor: colors.buttonEdge, marginTop: pressed ? lip - 2 : 0, minHeight: pressed ? h - lip + 2 : h } : null),
          opacity: inactive ? 0.45 : pressed && !thick ? 0.8 : 1,
        },
        fullWidth && { alignSelf: 'stretch' },
        flex && { flex: 1 },
      ]}
    >
      {thick ? <LinearGradient pointerEvents="none" colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h * 0.45 }} /> : null}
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
