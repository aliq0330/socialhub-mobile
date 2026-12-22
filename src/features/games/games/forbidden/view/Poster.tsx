import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { POSTERS, STAMPS, type Poster as PosterLook } from '../skins';

/** What is printed behind the word; 200 x 60, also in the store's picture. */
export function BandArt({ p }: { p: PosterLook }) {
  const o = 0.17;
  switch (p.art) {
    case 'halftone': return <G opacity={o + 0.05}>{Array.from({ length: 78 }, (_, i) => <Circle key={i} cx={(i % 13) * 16 + 6 + (Math.floor(i / 13) % 2) * 8} cy={Math.floor(i / 13) * 11 + 3} r={1 + (Math.floor(i / 13) + 1) * 0.65} fill={p.onBand} />)}</G>;
    case 'brick': return <G opacity={o}>{Array.from({ length: 30 }, (_, i) => <Rect key={i} x={(i % 6) * 36 - (Math.floor(i / 6) % 2) * 18} y={Math.floor(i / 6) * 13} width={33} height={10} rx={2} fill={p.onBand} />)}</G>;
    case 'neon': return <G opacity={0.4}><Path d="M0 58H200M20 60L70 26M60 60L86 26M100 60V26M140 60L114 26M180 60L130 26M0 46H200M0 36H200M0 28H200" stroke={p.strike} strokeWidth={1} /></G>;
    case 'stars': return <G opacity={0.6}>{Array.from({ length: 22 }, (_, i) => <Circle key={i} cx={(i * 37) % 200} cy={(i * 23) % 60} r={0.8 + (i % 3) * 0.6} fill={p.onBand} />)}<Path d="M150 52C166 60 196 22 190 12" stroke={p.onBand} strokeWidth={2} fill="none" /></G>;
    case 'waves': return <G opacity={o + 0.04}>{[14, 28, 42, 56].map((y) => <Path key={y} d={`M0 ${y}${'q10 -8 20 0t20 0'.repeat(5)}`} stroke={p.onBand} strokeWidth={3} fill="none" />)}</G>;
    case 'crown': return <G opacity={0.3}>{[28, 100, 172].map((x) => <Path key={x} d="M-13 12L-16 -7L-7 0L0 -12L7 0L16 -7L13 12Z" fill={p.onBand} transform={`translate(${x} 32)`} />)}</G>;
    default: return <G opacity={o}>{Array.from({ length: 14 }, (_, i) => <Path key={i} d={`M${i * 20 - 40} 60L${i * 20 + 4} 0H${i * 20 + 14}L${i * 20 - 30} 60Z`} fill={p.onBand} />)}</G>;
  }
}

/** The card of the one who describes: the word, and the five words nobody may write. `hit` = the forbidden word that is being typed right now. */
export const WordPoster = memo(function WordPoster({ word, banned, width, poster, hit, lang }: { word: string; banned: readonly string[]; width: number; poster: string; hit: string | null; lang: 'tr' | 'en' }) {
  const t = useT();
  const { typography } = useTheme();
  const p = POSTERS[poster] ?? POSTERS.street!;
  const upper = (s: string) => s.toLocaleUpperCase(lang);
  const font = typography.heading.fontFamily;
  return (
    <View style={{ width, borderRadius: 14, borderWidth: 4, borderColor: p.rim, backgroundColor: p.paper, overflow: 'hidden', shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 7 }, elevation: 8 }} accessible accessibilityLabel={t('arcade.forbidden.cardLabel', { word, banned: banned.join(', ') })}>
      <View style={{ backgroundColor: hit === word ? p.strike : p.band, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', overflow: 'hidden' }}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 200 60" preserveAspectRatio="xMidYMid slice"><BandArt p={p} /></Svg>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1.15} style={{ fontFamily: font, fontSize: 38, lineHeight: 52, color: p.onBand }}>{upper(word)}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 0, paddingVertical: 8, paddingHorizontal: 10 }}>
        {banned.map((b) => (
          <View key={b} style={{ justifyContent: 'center', paddingHorizontal: 5, borderRadius: 5, backgroundColor: hit === b ? p.strike : 'transparent' }}>
            <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={{ fontFamily: font, fontSize: 21, lineHeight: 33, color: hit === b ? p.paper : p.ink }}>{upper(b)}</Text>
            {hit === b ? null : <View style={{ position: 'absolute', left: 0, right: 0, top: 16, height: 2.5, borderRadius: 2, backgroundColor: p.strike, opacity: 0.72, transform: [{ rotate: '-2deg' }] }} />}
          </View>
        ))}
      </View>
    </View>
  );
});

/** What the others see of the card. */
export function HiddenPoster({ width, poster, children }: { width: number; poster: string; children?: React.ReactNode }) {
  const { typography } = useTheme();
  const p = POSTERS[poster] ?? POSTERS.street!;
  return (
    <View style={{ width, height: width * 0.62, borderRadius: 14, borderWidth: 4, borderColor: p.rim, backgroundColor: p.band, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 200 60" preserveAspectRatio="xMidYMid slice"><BandArt p={p} /></Svg>
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: typography.heading.fontFamily, fontSize: width * 0.38, lineHeight: width * 0.54, color: p.onBand }}>?</Text>
      {children}
    </View>
  );
}

const points = (n: number, a: number, b: number): string => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? b : a; const x = (i / (n * 2)) * Math.PI * 2; return `${(Math.sin(x) * r).toFixed(1)} ${(-Math.cos(x) * r * 0.62).toFixed(1)}`; }).join('L');
/** The outlines of the stamps on -100..100 x -62..62. */
export const STAMP_SHAPES: Readonly<Record<string, string>> = {
  box: 'M-92 -36H92V36H-92Z', round: 'M-94 0A94 44 0 1 0 94 0A94 44 0 1 0 -94 0Z', burst: `M${points(14, 98, 76)}Z`, star: `M${points(6, 100, 80)}Z`, shield: 'M-90 -44C-40 -34 40 -34 90 -44V6C80 40 30 52 0 60C-30 52 -80 40 -90 6Z',
};
/** The stamp that comes down on a card when a forbidden word was written. */
export function StampMark({ stamp, text, width }: { stamp: string; text: string; width: number }) {
  const { typography } = useTheme();
  const s = STAMPS[stamp] ?? STAMPS.red!;
  return (
    <View style={{ width, height: width * 0.62, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-11deg' }] }}>
      <Svg style={StyleSheet.absoluteFill} width={width} height={width * 0.62} viewBox="-104 -64 208 128"><Path d={STAMP_SHAPES[s.shape]!} fill="#FFFFFF" fillOpacity={0.93} stroke={s.ink} strokeWidth={9} strokeLinejoin="round" /><Path d={STAMP_SHAPES[s.shape]!} fill="none" stroke={s.ink} strokeWidth={2.4} transform="scale(0.86 0.8)" /></Svg>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ fontFamily: typography.heading.fontFamily, fontSize: width * 0.2, lineHeight: width * 0.29, color: s.ink, maxWidth: width * 0.74 }}>{text}</Text>
    </View>
  );
}
