import { Children, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, Text as RNText, StyleSheet, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { getActiveLanguage } from '@/core/i18n';
import { dotted, fontFamilyFor, useTheme, type TypographyVariant } from '@/core/theme';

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

/**
 * Browsers know nothing of `adjustsFontSizeToFit`: a long name on one line would end in "…". This writes it smaller there, measured again when its box or its typeface changes.
 * Phones do it themselves (the element is left alone).
 */
function useFitOnWeb(on: boolean, full: number, family: string | undefined, least: number, words: ReactNode) {
  const ref = useRef<ComponentRef<typeof RNText>>(null);
  useEffect(() => {
    const el = ref.current as unknown as HTMLElement | null;
    if (!on || !el) return;
    let here = true;
    const fit = () => {
      if (!here) return;
      el.style.fontSize = `${full}px`;
      // the words themselves are measured: `scrollWidth` is rounded, and a hair too wide already brings the "…"
      const range = document.createRange();
      range.selectNodeContents(el);
      const room = el.getBoundingClientRect().width;
      const wide = range.getBoundingClientRect().width;
      if (room > 0 && wide > room - 0.5) el.style.fontSize = `${full * Math.max(least, (room - 1) / wide)}px`;
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    void document.fonts?.ready.then(fit);
    return () => { here = false; seen.disconnect(); };
  }, [on, full, family, least, words]);
  return ref;
}

export function Text({ variant = 'body', tone, style, children, ...rest }: TextProps) {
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
  const drawn = withFont([typography[variant], { color }, style]);
  const letters = (x: ReactNode): ReactNode => (typeof x === 'string' ? dotted(x, drawn.fontFamily, getActiveLanguage()) : x);
  const fit = Platform.OS === 'web' && !!rest.adjustsFontSizeToFit && rest.numberOfLines === 1;
  const box = useFitOnWeb(fit, drawn.fontSize ?? 15, drawn.fontFamily, rest.minimumFontScale ?? 0.5, typeof children === 'string' ? children : null);
  return <RNText {...rest} {...(fit ? { ref: box } : null)} style={drawn}>{Array.isArray(children) ? Children.map(children, letters) : letters(children)}</RNText>;
}
