import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useTheme, type TypographyVariant } from '@/core/theme';

export type TextTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'onPrimary';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
}

export function Text({ variant = 'body', tone = 'primary', style, ...rest }: TextProps) {
  const { colors, typography } = useTheme();
  const color = {
    primary: colors.text,
    secondary: colors.textSecondary,
    muted: colors.textMuted,
    accent: colors.primary,
    danger: colors.danger,
    onPrimary: colors.onPrimary,
  }[tone];
  const uppercase = variant === 'overline' ? ({ textTransform: 'uppercase' } as const) : null;
  return <RNText {...rest} style={[typography[variant], { color }, uppercase, style]} />;
}
