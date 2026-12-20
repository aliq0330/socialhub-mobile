import { ActivityIndicator, Pressable, View } from 'react-native';

import { useGlass, useTheme } from '@/core/theme';

import { GlassSurface } from './GlassSurface';
import { Icon, type IconName } from './Icon';

interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** `ghost` has no border or fill (navigation bars). `solid` is the accent button. `hud` sits on the 3D view. `glass` is a round Liquid Glass button floating over content. */
  variant?: 'outline' | 'ghost' | 'solid' | 'hud' | 'glass';
  size?: number;
  /** Small brass dot (unread). */
  dot?: boolean;
  disabled?: boolean;
  /** `hud` buttons are round by default; the top bar of the 3D room uses rounded squares. */
  shape?: 'round' | 'square';
  /** Shows a spinner instead of the icon (and ignores presses). */
  busy?: boolean;
  /** Icon colour override (a delete button: danger; a send button on brass: the default). */
  color?: string;
}

/** 44 × 44, radius 14, hairline border. Every icon-only control in the app uses this. */
export function IconButton({ icon, label, onPress, variant = 'outline', size = 44, dot, disabled, shape, busy, color }: IconButtonProps) {
  const { colors, radius } = useTheme();
  const { mode } = useGlass();
  const bg = variant === 'solid' ? colors.primary : variant === 'outline' ? colors.surface : variant === 'hud' ? colors.hud : 'transparent';
  const fg = color ?? (variant === 'solid' ? colors.onPrimary : variant === 'hud' ? colors.onHud : colors.text);
  const glyph = busy ? <ActivityIndicator size="small" color={fg} /> : <Icon name={icon} size={22} color={fg} />;
  // `outline` and `solid` buttons are glass too (solid = brass glass); `ghost` (bare nav icons) and `hud` (on the 3D view) stay flat on purpose.
  const asGlass = variant === 'glass' || ((variant === 'outline' || variant === 'solid') && mode !== 'flat');
  if (asGlass) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled || busy || !onPress}
        onPress={onPress}
        hitSlop={size < 44 ? 6 : 0}
        style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}
      >
        <GlassSurface radius={variant === 'glass' || shape === 'round' ? size / 2 : radius.button} floating={variant === 'glass'} interactive tint={variant === 'solid' ? colors.primary : undefined} contentStyle={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          {glyph}
          {dot ? <View style={{ position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} /> : null}
        </GlassSurface>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || busy || !onPress}
      onPress={onPress}
      hitSlop={size < 44 ? 6 : 0}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: variant === 'hud' && shape !== 'square' ? size / 2 : radius.button,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: variant === 'outline' || variant === 'hud' ? 1 : 0,
        borderColor: variant === 'hud' ? colors.hudHair : colors.border,
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      })}
    >
      {glyph}
      {dot ? (
        <View
          style={{
            position: 'absolute',
            top: 10,
            right: 11,
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.primary,
            borderWidth: 2,
            borderColor: variant === 'outline' ? colors.surface : colors.background,
          }}
        />
      ) : null}
    </Pressable>
  );
}
