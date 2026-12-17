import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useTheme, type TypographyVariant } from '@/core/theme';

export type TextTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'onPrimary' | 'success' | 'info';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
}

export function Text({ variant = 'body', tone, style, ...rest }: TextProps) {
  const { colors, typography } = useTheme();
  const resolvedTone: TextTone = tone ?? (variant === 'overline' ? 'muted' : 'primary');
  const color = {
    primary: colors.text,
    secondary: colors.textSecondary,
    muted: colors.textMuted,
    accent: colors.primaryInk,
    danger: colors.danger,
    onPrimary: colors.onPrimary,
    success: colors.success,
    info: colors.info,
  }[resolvedTone];
  const uppercase = variant === 'overline' ? ({ textTransform: 'uppercase' } as const) : null;
  return <RNText {...rest} style={[typography[variant], { color }, uppercase, style]} />;
}
