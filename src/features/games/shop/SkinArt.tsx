import { memo, useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { packedPicture, STORE_PACKS } from '@/core/packs';

import { CardBack, CardFace } from '../kit/cards/CardFace';
import { CROSSHAIRS } from '../games/nightfall/skins';
import { CrossArt } from '../games/nightfall/components/CrossArt';
import { CardBehind } from '../games/vampire/view/RoleCard';
import { PlacePicture } from '../games/vampire/view/Scene';
import { PAINT_COLORS, VEHICLE_ART } from './garage';
import { StormBack, StormCard } from '../games/colorstorm/view/StormCard';
import { ARENA_DRAWS, car } from './previewsArena';
import { TABLE_DRAWS } from './previewsTable';
import { PICTURES } from './pictures';
import { WAVE7_DRAWS } from './previewsWave7';
import { Piece } from './VictoryEffect';
import { victoryShow } from './victory';

/** Ribbon and medal of a title and a badge, in the colour of its rarity. */
export const RARITY_INK = { common: ['#8FA3B8', '#5C6C80'], rare: ['#4CA8FF', '#1F62C8'], epic: ['#B07CFF', '#6A34C8'], legendary: ['#FFD23F', '#D98A12'] } as const;

const STAR = 'M0 -14L3.9 -4.6L14 -4.4L6 1.9L8.7 11.6L0 6L-8.7 11.6L-6 1.9L-14 -4.4L-3.9 -4.6Z';

function Medal({ rarity, kind }: { rarity: keyof typeof RARITY_INK; kind: string }) {
  const [a, b] = RARITY_INK[rarity];
  return (
    <>
      <Path d="M38 6H54L64 40H50ZM82 6H66L56 40H70Z" fill={b} /><Path d="M38 6H46L58 40H50ZM82 6H74L62 40H70Z" fill={a} />
      <Circle cx={60} cy={56} r={27} fill="#000000" opacity={0.25} /><Circle cx={60} cy={53} r={27} fill={b} /><Circle cx={60} cy={53} r={23} fill={a} /><Circle cx={60} cy={53} r={18} fill={b} opacity={0.5} />
      {kind === 'streak' ? <G transform="translate(60 53)"><Path d="M1 -15C4 -9 11 -5 10 4C9 11 5 14 0 14C-6 14 -10 10 -10 4C-10 0 -7 -2 -6 -6C-4 -5 -3 -3 -3 -1C1 -4 2 -9 1 -15Z" fill="#FFFFFF" /></G>
        : kind === 'collector' ? <G transform="translate(60 53)"><Path d="M-9 -9H9L14 -2L0 14L-14 -2Z" fill="#FFFFFF" /><Path d="M-14 -2H14M-5 -9L-6 -2L0 14L6 -2L5 -9" stroke={b} strokeWidth={1.8} fill="none" /></G>
          : <Path d={STAR} fill="#FFFFFF" transform="translate(60 53)" />}
      <Path d="M42 42C46 34 54 30 62 31" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.7} />
    </>
  );
}

function Title({ rarity }: { rarity: keyof typeof RARITY_INK }) {
  const [a, b] = RARITY_INK[rarity];
  return (
    <>
      <Path d="M4 40L18 50L4 62H28V40ZM116 40L102 50L116 62H92V40Z" fill={b} /><Path d="M16 32H104V56H16Z" fill={a} /><Path d="M16 32H104V38H16Z" fill="#FFFFFF" opacity={0.3} />
      <Path d="M44 24L40 6L51 14L60 2L69 14L80 6L76 24Z" fill={a} stroke={b} strokeWidth={2} strokeLinejoin="round" />{[36, 48, 60, 72, 84].map((x) => <Path key={x} d={STAR} fill="#FFFFFF" transform={`translate(${x} 45) scale(0.36)`} />)}
      <Path d="M30 66C40 78 80 78 90 66" stroke={b} strokeWidth={3} fill="none" strokeLinecap="round" />
    </>
  );
}

export interface SkinArtProps {
  gameId: string;
  slot: string;
  value: string;
  rarity: keyof typeof RARITY_INK;
  width: number;
}

/** Sheets that were already taken out of their pack: a list that scrolls back shows its pictures at once. */
const sheets = new Map<string, string>();

/** One photograph out of the sheet of its counter. A hair larger than its frame, so no neighbour shines through at the edge. */
function Photo({ name, of, at, width, height }: { name: string; of: readonly string[]; at: number; width: number; height: number }) {
  const w = width * 1.02;
  const h = height * 1.02;
  const rows = Math.ceil(of.length / 2);
  const [uri, setUri] = useState(sheets.get(name));
  useEffect(() => {
    let alive = true;
    const had = sheets.get(name);
    setUri(had);
    if (!had) packedPicture(STORE_PACKS, `store/${name}.webp`).then((p) => { sheets.set(name, p.uri); if (alive) setUri(p.uri); }, () => undefined); // without its photograph a good still has its name
    return () => { alive = false; };
  }, [name]);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} fadeDuration={0} resizeMode="stretch" accessibilityIgnoresInvertColors style={{ position: 'absolute', width: w * 2, height: h * rows, left: -(at % 2) * w - (w - width) / 2, top: -Math.floor(at / 2) * h - (h - height) / 2 }} /> : null}
    </View>
  );
}

/**
 * The picture of a thing in a game's store, 4:3: a photograph from the game's own 3D scene (`tools/store-pictures`), for the flat games a drawing
 * from the palettes the game itself uses. Decoration: its name stands beside it.
 */
export const SkinArt = memo(function SkinArt({ gameId, slot, value, rarity, width }: SkinArtProps) {
  const height = width * 0.75;
  const key = `${gameId}_${slot}`;
  const photos = PICTURES[`${gameId}_${slot}`];
  const at = photos?.indexOf(value) ?? -1;
  if (photos && at >= 0) return <Photo name={key} of={photos} at={at} width={width} height={height} />;
  const box = { width, height, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const };
  if (slot === 'back' && ['pisti', 'batak', 'king', 'rummy51', 'bluff'].includes(gameId)) {
    const w = width * 0.36;
    return <View style={box}><View style={{ position: 'absolute', transform: [{ translateX: -width * 0.15 }, { rotate: '-10deg' }] }}><CardBack width={w} back={value} /></View><View style={{ position: 'absolute', transform: [{ translateX: width * 0.15 }, { translateY: 3 }, { rotate: '9deg' }] }}><CardBack width={w} back={value} /></View></View>;
  }
  if (slot === 'face') {
    const w = width * 0.36;
    return <View style={box}><View style={{ position: 'absolute', transform: [{ translateX: -width * 0.16 }, { rotate: '-9deg' }] }}><CardFace card={11} width={w} style={value} /></View><View style={{ position: 'absolute', transform: [{ translateX: width * 0.15 }, { translateY: 2 }, { rotate: '8deg' }] }}><CardFace card={13} width={w} style={value} /></View></View>;
  }
  if (key === 'colorstorm_pack' || key === 'colorstorm_cover') {
    const w = width * 0.36;
    const one = (card: number) => (slot === 'pack' ? <StormCard card={card} width={w} pack={value} /> : <StormBack width={w} cover={value} />);
    return <View style={box}><View style={{ position: 'absolute', transform: [{ translateX: -width * 0.17 }, { rotate: '-10deg' }] }}>{one(5)}</View><View style={{ position: 'absolute', transform: [{ translateX: width * 0.17 }, { translateY: width * 0.02 }, { rotate: '9deg' }] }}>{one(100)}</View></View>;
  }
  if (key === 'vampire_card') return <View style={box}><CardBehind width={width * 0.42} height={width * 0.62} seal={value} /></View>;
  if (key === 'vampire_scene') return <View style={box}><View style={{ position: 'absolute', left: -width * 0.1, top: -width * 0.2, width: width * 1.2, height: width * 1.92 }}><PlacePicture scene={value} /></View></View>;
  if (key === 'nightfall_crosshair') {
    const c = CROSSHAIRS[value];
    return <View style={[box, { backgroundColor: '#17202C' }]}><Svg width={width} height={height} viewBox="0 0 120 90" style={{ position: 'absolute' }}><Path d="M0 60L30 44H90L120 60V90H0Z" fill="#263445" /><Rect x={72} y={22} width={30} height={34} fill="#314357" /><Path d="M54 90L57 62A5 5 0 1 1 63 62L66 90Z" fill="#0E141C" /></Svg><View style={{ position: 'absolute', left: width / 2, top: height / 2 }}>{c ? <CrossArt shape={c.shape} color={c.color} reach={width * 0.15} /> : null}</View></View>;
  }
  if (slot === 'victory') {
    const show = victoryShow(gameId, value);
    if (!show) return null;
    const at = show.motion === 'burst' ? [[50, 48, 0.44], [22, 26, 0.24], [78, 24, 0.26], [18, 72, 0.22], [82, 74, 0.24], [50, 12, 0.18]] : show.motion === 'orbit' ? [[50, 46, 0.42], [16, 40, 0.22], [84, 40, 0.22], [28, 74, 0.26], [72, 74, 0.26], [34, 16, 0.18], [66, 16, 0.18]] : [[28, 26, 0.34], [70, 36, 0.4], [40, 68, 0.36], [12, 60, 0.22], [88, 74, 0.26], [54, 12, 0.2]];
    return (
      <View style={[box, { backgroundColor: '#1A1236' }]}>
        <Svg width={width} height={height} viewBox="0 0 120 90" style={{ position: 'absolute' }}>{Array.from({ length: 9 }, (_, i) => <Path key={i} d="M60 45L200 28V62Z" fill={show.colours[0]} opacity={0.13} transform={`rotate(${i * 40} 60 45)`} />)}</Svg>
        {at.map(([x, y, s], i) => <View key={i} style={{ position: 'absolute', left: (x! / 100) * width - (s! * width) / 2, top: (y! / 100) * height - (s! * width) / 2, transform: [{ rotate: `${(i * 47) % 50 - 25}deg` }] }}><Piece shape={show.shape} color={show.colours[i % show.colours.length]!} size={s! * width} /></View>)}
      </View>
    );
  }
  const draw = TABLE_DRAWS[key] ?? ARENA_DRAWS[key] ?? WAVE7_DRAWS[key];
  return (
    <Svg width={width} height={height} viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" accessibilityElementsHidden importantForAccessibility="no">
      {draw ? draw(value) : slot === 'title' ? <Title rarity={rarity} /> : key === 'racing_vehicle' ? car(VEHICLE_ART[value] ?? '#8FA3B8', null) : key === 'racing_paint' ? car(PAINT_COLORS[value] ?? '#8FA3B8', null) : <Medal rarity={rarity} kind={value} />}
    </Svg>
  );
});

/** The ground of a store picture: a dark studio with a breath of the colour of its rarity. */
const mix = (hex: string, over: string, k: number): string => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k + parseInt(over.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('')}`;
const GROUNDS = Object.fromEntries(Object.entries(RARITY_INK).map(([r, [a, b]]) => [r, [mix(a, '#1B1F2A', 0.3), mix(b, '#080A10', 0.2)]])) as unknown as Record<keyof typeof RARITY_INK, readonly [string, string]>;
export const tileGround = (rarity: keyof typeof RARITY_INK): readonly [string, string] => GROUNDS[rarity];
