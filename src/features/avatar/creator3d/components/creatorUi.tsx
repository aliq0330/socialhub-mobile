import { useFonts } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text as RNText, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme, type CreatorColors } from '@/core/theme';

/**
 * The building blocks of the creator screen. The screen follows its own design canvas (the app's colours as `colors.creator`, the phone's own
 * typeface, big rounded cards), so these stay inside the creator; the rest of the app uses `src/shared/components`.
 */
export const useCreatorColors = (): CreatorColors => useTheme().colors.creator;

const SYSTEM_FONT = Platform.select({ web: "-apple-system, 'SF Pro Text', Inter, system-ui, sans-serif", default: undefined });

/** The design's in-between weights; a phone only has whole hundreds, a browser draws them as designed. */
export const HEAVY = Platform.select({ web: '650', default: '600' }) as TextStyle['fontWeight'];
export const MEDIUM = Platform.select({ web: '550', default: '500' }) as TextStyle['fontWeight'];

/** The phone's own typeface; the text grows a little with the phone's text size, the cards have fixed heights. */
export function CreatorText({ size = 15, weight = '400', color, style, ...rest }: TextProps & { size?: number; weight?: TextStyle['fontWeight']; color?: string }) {
  const c = useCreatorColors();
  return <RNText maxFontSizeMultiplier={1.15} {...rest} style={[{ fontFamily: SYSTEM_FONT, fontSize: size, lineHeight: Math.round(size * 1.3), fontWeight: weight, color: color ?? c.text }, style]} />;
}

/** Input text in the same typeface. */
export const creatorInput = (size: number, weight: TextStyle['fontWeight']): TextStyle => ({ fontFamily: SYSTEM_FONT, fontSize: size, fontWeight: weight, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) });

const LETTER_FONT = 'Anton_400Regular';
/** Anton (SIL Open Font License, `@expo-google-fonts/anton`): only for the big name, and only loaded on this screen. */
export function useLetterFont(): string | null {
  const [loaded] = useFonts({ [LETTER_FONT]: require('@expo-google-fonts/anton/400Regular/Anton_400Regular.ttf') });
  return loaded ? LETTER_FONT : null;
}

/** A line icon of the design, given as its paths on a 24 × 24 grid. */
export function LineIcon({ paths, size, width = 1.9, color }: { paths: readonly string[]; size: number; width?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {paths.map((d) => (
        <Path key={d} d={d} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

export const ICONS = {
  close: ['M6 6l12 12M18 6L6 18'],
  undo: ['M9 5L4.5 9.5 9 14', 'M5 9.5h9a5.5 5.5 0 0 1 0 11h-3'],
  expand: ['M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5'],
  reset: ['M20 12a8 8 0 1 1-2.6-5.9', 'M20 3.5V8h-4.5'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  none: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M5.6 18.4L18.4 5.6'],
  body: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-3.9 3.6-6 7.5-6s6.9 2.1 7.5 6'],
  face: ['M12 3.5c4.2 0 7 3 7 7.5 0 5-3.2 9.5-7 9.5S5 16 5 11c0-4.5 2.8-7.5 7-7.5zM9.2 11v.6M14.8 11v.6M9.8 15.6c1.3 1 3.1 1 4.4 0'],
  hair: ['M5.500 20.500c-1.800-3.300-2.300-6.600-1.900-9.700C4.200 6.200 7.600 3.500 12 3.500s7.800 2.700 8.400 7.300c.4 3.100-.1 6.400-1.900 9.700', 'M7.800 12.200c3-.3 5.600-1.700 7.200-4.200.6 2.200 1.300 3.500 2.300 4.300', 'M7.800 12.200c.1 4.300 1.700 7 4.200 7s4.300-2.500 5.300-6.700'],
  clothes: ['M9 4L4 6.5 2.8 11l3.4.8V20h11.6v-8.2l3.4-.8L20 6.5 15 4c-.5 1.5-1.6 2.3-3 2.3S9.5 5.500 9 4z'],
  animation: ['M13.5 5.5a1.8 1.8 0 1 0 0-.1zM6 11l4-2.5 3.5 1.5 1.5 3 3.5 1M11.5 9.5L10 14l3.500 2.500L14 21M9.800 15l-1.300 3L5 19'],
} as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Everything that can be pressed shrinks a little under the finger. */
export function Press({ children, style, label, selected, disabled, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; label?: string; selected?: boolean; disabled?: boolean; onPress: () => void }) {
  const calm = useReducedMotion();
  const [down, setDown] = useState(false);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      // (an animated component takes no style function, hence the state)
      style={[style, { transform: [{ scale: down && !calm ? 0.96 : 1 }], transitionProperty: 'transform', transitionDuration: calm ? 0 : 180 }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** 44 × 44 round button lying on the stage. */
export function RoundButton({ icon, size, label, color, disabled, onPress }: { icon: readonly string[]; size: number; label: string; color?: string; disabled?: boolean; onPress: () => void }) {
  const c = useCreatorColors();
  return (
    <Press label={label} disabled={disabled} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.glass, borderWidth: 1, borderColor: c.edge }}>
      <LineIcon paths={icon} size={size} color={color ?? c.text} />
    </Press>
  );
}

/** Pill button: `accent` is the one main action, the other lies on the dock colour. */
export function PillButton({ label, height, accent, busy, padding = 20, onPress, style }: { label: string; height: number; accent?: boolean; busy?: boolean; padding?: number; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useCreatorColors();
  const ink = accent ? c.onAccent : c.text;
  return (
    <Press
      label={label}
      disabled={busy}
      onPress={onPress}
      style={[{ height, paddingHorizontal: padding, borderRadius: height / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: accent ? c.accent : c.dock }, accent ? null : { borderWidth: 1, borderColor: c.edge }, style]}
    >
      <CreatorText weight={HEAVY} color={ink} numberOfLines={1} style={{ opacity: busy ? 0 : 1 }}>
        {label}
      </CreatorText>
      {busy ? <ActivityIndicator size="small" color={ink} style={{ position: 'absolute' }} /> : null}
    </Press>
  );
}

/** The outline of a card, over its picture: a hairline, or the accent ring of the chosen one. */
export function CardRing({ on, radius }: { on: boolean; radius: number }) {
  const c = useCreatorColors();
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius, borderWidth: on ? 2.5 : 1, borderColor: on ? c.accentInk : c.edge }} />;
}

/** A row of words of which one is chosen (parts of the face, kinds of clothes). */
export function WordTab({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useCreatorColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={{ height: 44, justifyContent: 'center' }}>
      <CreatorText size={16} weight={on ? '700' : '500'} color={on ? c.text : c.text2} numberOfLines={1}>
        {label}
      </CreatorText>
    </Pressable>
  );
}

/** A rail of cards that opens at `start` px, so the chosen card is on screen (`contentOffset` does nothing in a browser). */
export function CardRail({ start, snap, gap, side, paddingVertical, children }: { start: number; snap?: number; gap: number; side: number; paddingVertical?: number; children: ReactNode }) {
  const rail = useRef<ComponentRef<typeof ScrollView>>(null);
  const first = useRef(start);
  useEffect(() => {
    if (first.current > 0) rail.current?.scrollTo({ x: first.current, animated: false });
  }, []);
  return (
    <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: first.current, y: 0 }} snapToInterval={snap} decelerationRate={snap ? 'fast' : 'normal'} contentContainerStyle={{ gap, paddingHorizontal: side, paddingVertical }}>
      {children}
    </ScrollView>
  );
}

/** Small chips under the words: the kinds on one shelf ("all" first). */
export function ChipRow({ chips }: { chips: readonly { key: string; label: string; on: boolean; onPress: () => void }[] }) {
  const c = useCreatorColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 34, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      {chips.map((k) => (
        <Pressable
          key={k.key}
          accessibilityRole="button"
          accessibilityLabel={k.label}
          accessibilityState={{ selected: k.on }}
          hitSlop={{ top: 6, bottom: 6 }}
          onPress={k.onPress}
          style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: k.on ? c.text : c.well, borderWidth: 1, borderColor: k.on ? c.text : c.edge }}
        >
          <CreatorText size={13} weight="600" color={k.on ? c.bg : c.text2} numberOfLines={1}>
            {k.label}
          </CreatorText>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** A colour that is data (skin, hair, eyes): one colour, or two that run into each other. */
export interface Swatch {
  id: string | null;
  label: string;
  colors: readonly [string] | readonly [string, string] | null;
}

/** A row of round colours; the chosen one has the accent ring. Without colours: "as made". It opens with the chosen one on screen. */
export function SwatchRow({ title, swatches, chosen, width, onPick }: { title: string; swatches: readonly Swatch[]; chosen: string | null; width: number; onPick: (id: string | null) => void }) {
  const c = useCreatorColors();
  const at = swatches.findIndex((s) => s.id === chosen);
  return (
    <CardRail start={Math.max(0, 16 + (at + 2) * 44 - width)} gap={0} side={16}>
      {swatches.map(({ id, label, colors }) => {
        const on = id === chosen;
        return (
          <Press key={id ?? 'original'} label={`${title}: ${label}`} selected={on} onPress={() => onPick(id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            {colors === null ? <OriginalSwatch /> : <LinearGradient colors={[colors[0], colors[1] ?? colors[0]]} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.8, y: 0.9 }} style={{ width: 30, height: 30, borderRadius: 15 }} />}
            <View pointerEvents="none" style={[{ position: 'absolute' }, on ? { width: 41, height: 41, borderRadius: 20.5, borderWidth: 2.5, borderColor: c.accentInk } : { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.tick }]} />
          </Press>
        );
      })}
    </CardRail>
  );
}

/** "As made": the first swatch of a colour row, half filled across its diagonal. */
export function OriginalSwatch() {
  const c = useCreatorColors();
  return <LinearGradient colors={[c.text2, c.text2, c.line, c.line, c.clear, c.clear]} locations={[0, 0.46, 0.46, 0.54, 0.54, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 30, height: 30, borderRadius: 15 }} />;
}
