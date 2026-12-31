import { Children, createContext, isValidElement, useContext, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, Text as RNText, StyleSheet, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { getActiveLanguage } from '@/core/i18n';
import { dotted, fontFamilyFor, fontHasLanguage, leastLine, plainSpacing, useSide, useTheme, type TypographyVariant } from '@/core/theme';

/** Words inside a sentence that is already drawn: the sentence decides its direction. */
const InText = createContext(false);

export type TextTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'onPrimary' | 'success' | 'info';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
}

/**
 * Sora: the weight picks the font file (`fontFamilyFor`), and `fontWeight` is then dropped so no platform fakes a second bold.
 * A language whose letters the typeface does not have is written in the phone's own font, with the weight (`fontLanguages.ts`).
 * Exported for `TextInput`s, which cannot be drawn through `Text`.
 */
export function withFont(style: StyleProp<TextStyle>): TextStyle {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  const language = getActiveLanguage();
  const family = rest.fontFamily ?? fontFamilyFor(fontWeight);
  const roomy = rest.lineHeight !== undefined && rest.fontSize !== undefined ? Math.max(rest.lineHeight, Math.ceil(rest.fontSize * leastLine(language))) : rest.lineHeight;
  const out: TextStyle = { ...rest, ...(roomy === undefined ? null : { lineHeight: roomy }), ...(plainSpacing(language) ? { letterSpacing: 0 } : null) };
  if (fontHasLanguage(family, language)) return { ...out, fontFamily: family };
  // the lettering of a game becomes heavy; Sora keeps the weight that was asked for
  return { ...out, fontFamily: undefined, fontWeight: rest.fontFamily && !rest.fontFamily.startsWith('Sora') ? '800' : (fontWeight ?? '400') };
}

/** Letters of Arabic: such a text runs from right to left; names, codes and scores on the same page do not. */
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/;
const plainText = (x: ReactNode): string | null => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : Array.isArray(x) && x.every((y) => y === null || typeof y === 'boolean' || typeof y === 'string' || typeof y === 'number') ? x.map((y) => (typeof y === 'boolean' ? '' : (y ?? ''))).join('') : null);
/** The same with the words of the parts inside a sentence (links, names); null when a part draws its own words. */
const wordsOf = (x: ReactNode): string | null => {
  if (isValidElement<{ children?: ReactNode }>(x)) return x.props.children === undefined ? null : wordsOf(x.props.children);
  if (!Array.isArray(x)) return plainText(x ?? '') ?? (typeof x === 'boolean' ? '' : null);
  const parts = x.map((y) => wordsOf(y as ReactNode));
  return parts.includes(null) ? null : parts.join('');
};

/** In Arabic: which way the words run, and on the web (phones do it themselves) the side of the page they stand on. */
function sided(style: TextStyle, children: ReactNode, side: 'ltr' | 'rtl'): TextStyle {
  const words = wordsOf(children);
  const run = words === null || ARABIC.test(words) ? 'rtl' : 'ltr';
  if (Platform.OS !== 'web') return { ...style, writingDirection: run };
  const at = style.textAlign ?? 'left';
  const turned = side === 'rtl' && at === 'left' ? 'right' : side === 'rtl' && at === 'right' ? 'left' : at;
  return { ...style, writingDirection: run, textAlign: turned };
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
  const side = useSide();
  const inside = useContext(InText);
  const base = withFont([typography[variant], { color }, style]);
  const drawn = getActiveLanguage() === 'ar' && !inside ? sided(base, children, side) : base;
  const letters = (x: ReactNode): ReactNode => (typeof x === 'string' ? dotted(x, drawn.fontFamily, getActiveLanguage()) : x);
  const fit = Platform.OS === 'web' && !!rest.adjustsFontSizeToFit && rest.numberOfLines === 1;
  const box = useFitOnWeb(fit, drawn.fontSize ?? 15, drawn.fontFamily, rest.minimumFontScale ?? 0.5, typeof children === 'string' ? children : null);
  const body = Array.isArray(children) ? Children.map(children, letters) : letters(children);
  return <RNText {...rest} {...(fit ? { ref: box } : null)} style={drawn}>{plainText(children) === null ? <InText.Provider value>{body}</InText.Provider> : body}</RNText>;
}
