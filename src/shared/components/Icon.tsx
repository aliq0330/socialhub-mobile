import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/core/theme';

export type IconName = keyof typeof Ionicons.glyphMap;
export type IconTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'warning' | 'success' | 'info';

interface IconProps {
  name: IconName;
  size?: number;
  /** Semantic colour. Ignored when `color` is given. */
  tone?: IconTone;
  /** Explicit colour taken from the theme (e.g. `colors.onPrimary`). Never a raw hex. */
  color?: string;
}

export function Icon({ name, size = 20, tone = 'primary', color }: IconProps) {
  const { colors } = useTheme();
  const resolved =
    color ??
    {
      primary: colors.text,
      secondary: colors.textSecondary,
      muted: colors.textMuted,
      accent: colors.primary,
      danger: colors.danger,
      warning: colors.warning,
      success: colors.success,
      info: colors.info,
    }[tone];
  return <Ionicons name={name} size={size} color={resolved} />;
}
