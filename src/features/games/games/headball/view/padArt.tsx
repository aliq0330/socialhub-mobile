import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { Skill } from '../engine/skills';
import type { PadKey } from '../keys';

import { SkillMark } from './skillArt';

/** Artwork of the buttons and of the strip they stand on. Drawn once per size; a press only moves the finished picture. */
export interface Tone { top: string; low: string; edge: string; ink: string; mark: string }
const TONES: Record<'orange' | 'blue' | 'green' | 'red' | 'dark' | 'violet' | 'sea' | 'rose' | 'sun', Tone> = {
  orange: { top: '#FFC94D', low: '#F58A1B', edge: '#A9500A', ink: '#4A1F06', mark: '#FFFFFF' },
  blue: { top: '#7FD6FF', low: '#2B8FEA', edge: '#125396', ink: '#0A2B52', mark: '#FFFFFF' },
  green: { top: '#C4F266', low: '#5DB92C', edge: '#2F6C12', ink: '#173C08', mark: '#FFFFFF' },
  red: { top: '#FFB13D', low: '#F0301C', edge: '#8E140C', ink: '#4A0A05', mark: '#FFF3C4' },
  violet: { top: '#D7A6FF', low: '#8A3FF0', edge: '#4A1696', ink: '#2A0A5C', mark: '#FFFFFF' },
  sea: { top: '#8CF0E0', low: '#14A89A', edge: '#07625A', ink: '#053A36', mark: '#FFFFFF' },
  rose: { top: '#FF9DBB', low: '#E0346E', edge: '#8A1440', ink: '#4F0722', mark: '#FFFFFF' },
  sun: { top: '#FFF08A', low: '#E9A90C', edge: '#8F6203', ink: '#4A3200', mark: '#FFFFFF' },
  dark: { top: '#54606E', low: '#333D49', edge: '#161C23', ink: '#12181F', mark: '#F2F6FA' },
};
/** What a key shows: one of the moves everybody has, or the skill that was chosen for it. */
export type Mark = Exclude<PadKey, 'super' | 'second'> | Skill;
const TONE_OF: Record<Mark, keyof typeof TONES> = {
  left: 'orange', right: 'orange', jump: 'blue', low: 'green', high: 'orange',
  super: 'red', echo: 'violet', kite: 'sea', rug: 'rose', cushion: 'sun', umbrella: 'blue', line: 'green', hop: 'orange', spring: 'violet',
};
export const toneOf = (key: Mark, dim = false): Tone => TONES[dim ? 'dark' : TONE_OF[key]];

export const SOIL = ['#3B2A1E', '#241812'] as const;
export const TURF_EDGE = ['#7ED957', '#2F8F2F'] as const;

/** The key itself: a thick glossy cap with a dark rim. */
export const KeyCap = memo(function KeyCap({ tone, w, h }: { tone: Tone; w: number; h: number }) {
  const r = Math.min(w, h) * 0.26;
  const lift = Math.round(h * 0.09);
  // On the web all pictures of the page share their names.
  const id = tone.top.slice(1);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`cap${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={tone.top} /><Stop offset="1" stopColor={tone.low} /></LinearGradient>
        <LinearGradient id={`gloss${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.62" /><Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" /></LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} rx={r} fill="#120B07" />
      <Rect x={2.5} y={2.5} width={w - 5} height={h - 5} rx={r - 2} fill={tone.edge} />
      <Rect x={2.5} y={2.5} width={w - 5} height={h - 5 - lift} rx={r - 2} fill={`url(#cap${id})`} />
      <Rect x={6.5} y={5.5} width={w - 13} height={(h - lift) * 0.34} rx={r * 0.7} fill={`url(#gloss${id})`} />
    </Svg>
  );
});

const SHOE = 'M12 18 C12 14.6 15 13.4 18 14.4 L27.5 17 C29 24 33.5 28.6 40 31 L50 34.4 C55.2 36.4 57.4 40 56.8 45.4 L11 45.4 C9.4 45.4 8.4 44.2 8.7 42.3 Z';
const STUDS = 'M13 49 h6 l-1 5.4 h-4 z M27 49 h6 l-1 5.4 h-4 z M45 49 h6 l-1 5.4 h-4 z';

/** A football boot like a sticker: dark, with a light edge, so that it reads on every colour. */
function Boot({ tone, transform }: { tone: Tone; transform: string }) {
  return (
    <G transform={transform}>
      <Path d={`${SHOE} M8 44 h50 v5.5 h-50 z ${STUDS}`} fill={tone.mark} stroke={tone.mark} strokeWidth={6.5} strokeLinejoin="round" />
      <Path d={SHOE} fill={tone.ink} />
      <Path d="M20 42.5 L27.5 29.5 M27.5 42.8 L34 32.5 M35 43 L40.2 35" stroke={tone.mark} strokeWidth={3.4} strokeLinecap="round" fill="none" />
      <Rect x={7.6} y={45.4} width={50} height={4} rx={2} fill={tone.edge} />
      <Path d={STUDS} fill={tone.ink} />
    </G>
  );
}

export function Football({ x, y, r, ink }: { x: number; y: number; r: number; ink: string }) {
  const at = (a: number, d: number) => `${(x + Math.sin(a) * r * d).toFixed(2)} ${(y - Math.cos(a) * r * d).toFixed(2)}`;
  const five = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
  return (
    <G>
      <Circle cx={x} cy={y} r={r} fill="#FFFFFF" stroke={ink} strokeWidth={r * 0.17} />
      <Path d={`M${five.map((a) => at(a, 0.4)).join(' L')} Z`} fill={ink} />
      <Path d={five.map((a) => `M${at(a, 0.4)} L${at(a, 0.72)}`).join(' ')} stroke={ink} strokeWidth={r * 0.13} />
      <Path d={five.map((a) => `M${at(a - 0.34, 0.95)} L${at(a, 0.68)} L${at(a + 0.34, 0.95)} Z`).join(' ')} fill={ink} />
    </G>
  );
}

const line = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Pictures are wider than high, like the room above the word on a button. */
export const ICON_SHAPE = 84 / 54;

/** What a button does, as a picture on 84 x 54. */
export const PadIcon = memo(function PadIcon({ name, height, dim }: { name: Mark; height: number; dim?: boolean }) {
  const tone = toneOf(name, dim);
  const arrow = (d: string) => <><Path d={d} stroke={tone.ink} strokeWidth={12} {...line} /><Path d={d} stroke={tone.mark} strokeWidth={6.2} {...line} /></>;
  const speed = (d: string) => <Path d={d} stroke={tone.mark} strokeWidth={3.6} {...line} />;
  return (
    <Svg width={height * ICON_SHAPE} height={height} viewBox="0 0 84 54">
      {name === 'left' || name === 'right' ? (
        <G transform={name === 'left' ? 'translate(8 -5)' : 'matrix(-1 0 0 1 76 -5)'}>
          <Path d="M13 28.2 L40.5 9.6 C44.6 7 49 9.4 49 14 L49 50 C49 54.6 44.6 57 40.5 54.4 L13 35.8 C10 33.8 10 30.2 13 28.2 Z" fill={tone.ink} />
          <Path d="M20.5 29.8 L39.6 17 C41.4 15.8 43.2 16.8 43.2 19 L43.2 45 C43.2 47.2 41.4 48.2 39.6 47 L20.5 34.2 C18.6 33 18.6 31 20.5 29.8 Z" fill={tone.mark} />
        </G>
      ) : null}
      {name === 'low' ? (
        <>
          {speed('M3 28 h7 M2 37 h5 M3 46 h6')}
          <Boot tone={tone} transform="translate(5 2.5) scale(0.87)" />
          <Football x={70} y={39} r={12} ink={tone.ink} />
          {arrow('M48 13 H76 M67.5 6.5 L76.5 13 L67.5 19.5')}
        </>
      ) : null}
      {name === 'high' ? (
        <>
          <Boot tone={tone} transform="translate(1 13.5) rotate(-20 20 30) scale(0.72)" />
          <Football x={47} y={13.5} r={12} ink={tone.ink} />
          {arrow('M63 47 C73 39 75 26 72 13 M63.5 19.5 L71.8 10.5 L79 20.5')}
        </>
      ) : null}
      {name === 'jump' ? (
        <>
          <Boot tone={tone} transform="translate(-2 -3) scale(0.87)" />
          {speed('M8 51.5 h11 M25 51.5 h15 M46 51.5 h6')}
          {arrow('M66 45 V11 M55.5 20.5 L66 9 L76.5 20.5')}
        </>
      ) : null}
      <SkillMark name={name} tone={tone} ball={<Football x={42} y={22} r={12} ink={tone.ink} />} />
      {name === 'super' ? (
        <G transform="translate(14.5 0) scale(0.855)">
          <Path d="M33 2 C36 12 48 16 52 28 C55 25 55.5 21 55 18 C61 26 62 35 59 43 C55 55 45 62 32 62 C18 62 6 53 5 39 C4.4 30 9 24 13 18 C13.4 23 15 26 18 28 C18 17 25 10 33 2 Z" fill={dim ? tone.ink : '#7A0F06'} />
          <Path d="M33 11 C35 19 45 23 47 34 C49 33 51 31 52 29 C54 40 48 57 32 57 C18 57 10 48 11 38 C11.4 34 12 31 13.6 28.6 C15 33 18 35 21.5 35 C21 24 27 18 33 11 Z" fill={dim ? '#8B98A6' : '#FFD23C'} />
          <Football x={32} y={42} r={13.5} ink={dim ? tone.ink : '#5A0D05'} />
        </G>
      ) : null}
    </Svg>
  );
});

/** Grass edge on top, dark earth below: the strip belongs to the pitch, but nothing of the game is behind it. */
export const SoilStrip = memo(function SoilStrip() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 400 100">
        <Defs>
          <LinearGradient id="soil" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={SOIL[0]} /><Stop offset="1" stopColor={SOIL[1]} /></LinearGradient>
          <LinearGradient id="turf" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={TURF_EDGE[0]} /><Stop offset="1" stopColor={TURF_EDGE[1]} /></LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={400} height={100} fill="url(#soil)" />
        {[[18, 40], [60, 78], [96, 30], [140, 62], [188, 86], [214, 36], [262, 70], [300, 28], [338, 84], [380, 52]].map(([x, y], i) => <Rect key={i} x={x} y={y} width={5 + (i % 3) * 3} height={3} rx={1.5} fill="#FFFFFF" opacity={0.055} />)}
        <Rect x={0} y={0} width={400} height={5} fill="url(#turf)" />
        <Rect x={0} y={5} width={400} height={3} fill="#000000" opacity={0.28} />
      </Svg>
    </View>
  );
});
