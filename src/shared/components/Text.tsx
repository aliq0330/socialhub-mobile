import { Text as RNText, StyleSheet, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { fontFamilyFor, useTheme, type TypographyVariant } from '@/core/theme';

export type TextTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'onPrimary' | 'success' | 'info';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
}

/**
 * Sora: the weight picks the font file (`fontFamilyFor`), and `fontWeight` is then dropped so no platform fakes a second bold.
 * Exported for `TextInput`s, which cannot be drawn through `Text`.
 */
export function withFont(style: StyleProp<TextStyle>): TextStyle {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  return { ...rest, fontFamily: rest.fontFamily ?? fontFamilyFor(fontWeight) };
}

export function Text({ variant = 'body', tone, style, ...rest }: TextProps) {
  const { colors, typography } = useTheme();
  const resolvedTone: TextTone = tone ?? (variant === 'overline' ? 'secondary' : 'primary');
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
  return <RNText {...rest} style={withFont([typography[variant], { color }, style])} />;
}
