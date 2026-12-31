import { LinearGradient } from 'expo-linear-gradient';
import { memo, useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect as SvgRect, Stop } from 'react-native-svg';

import type { Rect, TableLayout } from '../client/tableLayout.ts';
import { TABLE_ART } from './art.ts';
import { useOkeySkin } from './skin.ts';

const OAK = require('../../../../../../assets/games/textures/oak.jpg') as number;
const FELT = require('../../../../../../assets/games/textures/felt.jpg') as number;
const ORNAMENT = require('../../../../../../assets/okey/ornament.png') as number;

/** The table without anything on it: a frame of dark oak, the cloth in the worn colour with a brass line and light in the middle. The fields of 101 lie on it (`GrowingCloth`). */
function TableClothBase({ layout }: { layout: Pick<TableLayout, 'cloth' | 'width' | 'height' | 'grid' | 'pile'> }) {
  const { cloth: skin } = useOkeySkin();
  const { cloth: c, width, height, grid } = layout;
  const round = { borderTopLeftRadius: 18, borderTopRightRadius: 18 };
  const flower = Math.min(height * 0.62, 330);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={OAK} style={{ position: 'absolute', width, height }} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: TABLE_ART.bgB, opacity: 0.45 }]} />
      <View style={[{ position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h, overflow: 'hidden', backgroundColor: skin.b }, round]}>
        <Image source={FELT} style={{ position: 'absolute', width: c.w, height, opacity: 0.2 }} resizeMode="cover" />
        <Lamp width={c.w} height={height} edge={skin.a} light={skin.tint ?? TABLE_ART.light} />
        {grid ? null : (
          <Image source={ORNAMENT} tintColor={TABLE_ART.stitch} style={{ position: 'absolute', left: (c.w - flower) / 2, top: layout.pile.y + layout.pile.h / 2 - c.y - flower / 2, width: flower, height: flower, opacity: 0.17 }} />
        )}
        <View style={[StyleSheet.absoluteFill, round, styles.inner]} />
      </View>
      <View style={[{ position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h }, round, styles.brass]} />
    </View>
  );
}
export const TableCloth = memo(TableClothBase);

/** The lamp over the table: light a little above the middle, the edges in the dark. */
function Lamp({ width, height, edge, light }: { width: number; height: number; edge: string; light: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`g${id}`} cx="50%" cy="34%" rx="62%" ry="88%" gradientUnits="objectBoundingBox">
          <Stop offset="0" stopColor={light} stopOpacity={0.36} />
          <Stop offset="0.5" stopColor={light} stopOpacity={0.07} />
          <Stop offset="0.62" stopColor={edge} stopOpacity={0.12} />
          <Stop offset="1" stopColor={edge} stopOpacity={0.86} />
        </RadialGradient>
      </Defs>
      <SvgRect x={0} y={0} width={width} height={height} fill={`url(#g${id})`} />
    </Svg>
  );
}

/** Dark oak in the colour of the worn rack: the rack and what lies under it down to the edge of the screen. */
export function RackWood({ rect }: { rect: Rect }) {
  const { rack: skin, key } = useOkeySkin();
  const bare = key.split('|')[1] === '' || key.split('|')[1] === 'oak';
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, overflow: 'hidden' }}>
      <Image source={OAK} style={{ position: 'absolute', width: rect.w, height: rect.w * 0.5 }} resizeMode="cover" />
      <LinearGradient colors={[skin.woodTop, skin.woodMid, skin.woodBottom]} style={[StyleSheet.absoluteFill, { opacity: bare ? 0.55 : 0.8 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { borderWidth: 3, borderBottomWidth: 0, borderColor: 'rgba(20,10,4,0.45)' },
  brass: { borderWidth: 1.5, borderBottomWidth: 0, borderColor: TABLE_ART.brass },
});
