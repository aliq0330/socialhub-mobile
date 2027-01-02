import { ActivityIndicator, Pressable, View } from 'react-native';

import { useTheme, withAlpha } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /**
   * `outline` (default) is the grey circle, `solid` the lime one, `ghost` has no fill, `glass` floats over pictures,
   * `hud` sits on the 3D view,
   * `onPhoto` sits on the black photo viewer in both themes.
   */
  variant?: 'outline' | 'ghost' | 'solid' | 'hud' | 'glass' | 'onPhoto';
  size?: number;
  /** Small lime dot (unread). */
  dot?: boolean;
  /** Count bubble (unread messages, people in a room). */
  count?: number;
  disabled?: boolean;
  /** Kept for the 3D room's older call sites; every icon button is round now. */
  shape?: 'round' | 'square';
  /** Shows a spinner instead of the icon (and ignores presses). */
  busy?: boolean;
  /** It switches something on and off: said so to a screen reader. */
  checked?: boolean;
  /** Icon colour override (a delete button: danger). */
  color?: string;
}

/** A round 44 pt button (48 on the 3D view). Every icon-only control in the app uses this. */
export function IconButton({ icon, label, onPress, variant = 'outline', size, dot, count, disabled, busy, checked, color }: IconButtonProps) {
  const { colors } = useTheme();
  const s = size ?? (variant === 'hud' ? 48 : 44);
  const bg = { outline: colors.surfaceSecondary, ghost: 'transparent', solid: colors.primary, hud: colors.hud, glass: colors.glassBar, onPhoto: withAlpha(colors.onPhoto, 0.14) }[variant];
  const fg = color ?? (variant === 'solid' ? colors.onPrimary : variant === 'hud' ? colors.onHud : variant === 'onPhoto' ? colors.onPhoto : colors.text);
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      aria-checked={checked}
      aria-busy={busy}
      accessibilityLabel={label}
      disabled={disabled || busy || !onPress}
      onPress={onPress}
      hitSlop={s < 44 ? 6 : 0}
      style={({ pressed }) => ({
        width: s,
        height: s,
        borderRadius: s / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      })}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : <Icon name={icon} size={20} color={fg} />}
      {count ? (
        <View style={{ position: 'absolute', end: -2, top: -2, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
          <Text variant="captionStrong" style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14, fontWeight: '800' }}>
            {count > 99 ? '99+' : count}
          </Text>
        </View>
      ) : dot ? (
        <View style={{ position: 'absolute', top: 10, end: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
      ) : null}
    </Pressable>
  );
}
