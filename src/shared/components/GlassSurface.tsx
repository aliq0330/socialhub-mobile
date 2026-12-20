import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { glassSpec, useGlass, useTheme, withAlpha, type GlassRole } from '@/core/theme';
import { BlurViewNative, GlassViewNative } from '@/core/theme/glassModules';

/** A tinted (coloured) glass stays see-through but must carry white/dark text: strong enough to read, weak enough to stay glass. */
const TINT_NATIVE_ALPHA = 0.8;
const TINT_FILL_ALPHA = 0.82;

interface GlassSurfaceProps {
  children?: ReactNode;
  /** Corner radius of the glass (a pill = half the height). */
  radius: number;
  /** Where the surface sits: position and margins. Applied to the outer wrapper. Put height and width in `contentStyle`. */
  style?: StyleProp<ViewStyle>;
  /** Size and layout of the glass itself and of its children: width, height, padding, direction, alignment. */
  contentStyle?: StyleProp<ViewStyle>;
  /** `bar` (tab bar, top bars), `sheet` (denser, carries forms), `control` (small buttons, chips). */
  role?: GlassRole;
  /** Reacts to touch like system glass (native look only). */
  interactive?: boolean;
  /** Solid colour used when the look is `flat` instead of the translucent default (a sheet keeps its normal surface colour). */
  flatColor?: string;
  /** Colour the glass itself (a prominent button: brass glass). The glass stays translucent; text on it should use the matching `on…` colour. */
  tint?: string;
  /** A soft drop shadow under the glass (floating bars and buttons). */
  floating?: boolean;
  /** Only the top corners are rounded (bottom sheets). */
  topOnly?: boolean;
  testID?: string;
}

/**
 * The one glass surface. iOS 26+: the system's Liquid Glass; older iPhones and the web: a backdrop blur with a thin wash;
 * Android: a translucent solid (blur only when turned on in Settings); "Reduce Transparency" or glass off: the same translucent solid.
 * Rules and numbers: `src/core/theme/glass.ts`.
 */
export function GlassSurface({ children, radius, style, contentStyle, role = 'control', interactive, flatColor, floating, topOnly, tint, testID }: GlassSurfaceProps) {
  const { colors, isDark, shadow } = useTheme();
  const { mode, intensity } = useGlass();
  const spec = glassSpec(mode, intensity, isDark, role);
  const corners: ViewStyle = topOnly ? { borderTopLeftRadius: radius, borderTopRightRadius: radius } : { borderRadius: radius };
  const edge = withAlpha(colors.glassEdge, spec.edgeAlpha);
  const outer: StyleProp<ViewStyle> = [corners, floating && mode !== 'native' ? shadow.floating : null, style];

  const GlassView = GlassViewNative;
  const BlurView = BlurViewNative;
  if (mode === 'native' && GlassView) {
    return (
      <View style={outer} testID={testID}>
        <GlassView
          glassEffectStyle={spec.nativeStyle}
          isInteractive={interactive}
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={tint ? withAlpha(tint, TINT_NATIVE_ALPHA) : spec.nativeTintAlpha > 0 ? withAlpha(colors.glassFlat, spec.nativeTintAlpha) : undefined}
          style={[corners, { overflow: 'hidden' }, contentStyle]}
        >
          {children}
        </GlassView>
      </View>
    );
  }

  const base = flatColor ?? colors.glassFlat;
  const fill = tint ? withAlpha(tint, mode === 'flat' ? 1 : TINT_FILL_ALPHA) : mode === 'blur' ? withAlpha(colors.glassTint, spec.fillAlpha) : flatColor ? flatColor : withAlpha(base, spec.fillAlpha);
  return (
    <View style={outer} testID={testID}>
      <View style={[corners, { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: edge, backgroundColor: mode === 'flat' ? fill : 'transparent' }, topOnly ? { borderBottomWidth: 0 } : null, contentStyle]}>
        {mode === 'blur' && BlurView ? (
          <>
            {/* zIndex -1: on the web an absolutely positioned layer would otherwise paint over plain (static) children such as an SVG icon. */}
            <BlurView intensity={spec.blur} tint={isDark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { zIndex: -1 }]} experimentalBlurMethod="dimezisBlurView" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: fill, zIndex: -1 }]} pointerEvents="none" />
          </>
        ) : null}
        {children}
      </View>
    </View>
  );
}
