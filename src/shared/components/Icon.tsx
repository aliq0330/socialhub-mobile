import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';

import { useSide, useTheme } from '@/core/theme';

import { GLYPHS, IONICON_TO_GLYPH, type GlyphName } from './glyphs';

export type IoniconName = keyof typeof Ionicons.glyphMap;
/** A SocialHub glyph (`glyphs.ts`) or any Ionicons name (kept so existing screens keep working). */
export type IconName = IoniconName | GlyphName;
export type IconTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'warning' | 'success' | 'info';

interface IconProps {
  name: IconName;
  size?: number;
  /** Semantic colour. Ignored when `color` is given. */
  tone?: IconTone;
  /** Explicit colour taken from the theme (e.g. `colors.onPrimary`). Never a raw hex. */
  color?: string;
  /** Fills the shape of a SocialHub glyph (a liked heart). Ionicons names ignore it. */
  filled?: boolean;
}

function glyphFor(name: string): GlyphName | null {
  if (Object.prototype.hasOwnProperty.call(GLYPHS, name)) return name as GlyphName;
  const alias = IONICON_TO_GLYPH[name];
  return alias ?? null;
}

/** Shapes that point along the line of reading: turned round on pages read from right to left. */
const POINTS = /^(chevron-(left|right)|arrow-(left|right|back|forward)|send|reply|logout|log-out|exit)/;

/** Line icon: the SocialHub glyph when one exists for the name, otherwise Ionicons. */
export function Icon({ name, size = 20, tone = 'primary', color, filled }: IconProps) {
  const { colors } = useTheme();
  const resolved =
    color ??
    {
      primary: colors.text,
      secondary: colors.textSecondary,
      muted: colors.textMuted,
      accent: colors.primaryInk,
      danger: colors.danger,
      warning: colors.warning,
      success: colors.success,
      info: colors.info,
    }[tone];
  const glyph = glyphFor(name);
  const turn = useSide() === 'rtl' && POINTS.test(glyph ?? name) ? { transform: [{ scaleX: -1 }] } : undefined;
  if (!glyph) return <Ionicons name={name as IoniconName} size={size} color={resolved} style={turn} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={turn} accessibilityElementsHidden importantForAccessibility="no">
      <Path d={GLYPHS[glyph]} stroke={resolved} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill={filled ? resolved : 'none'} />
    </Svg>
  );
}
