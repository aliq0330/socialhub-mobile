import { LinearGradient } from 'expo-linear-gradient';
import { memo, useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect as SvgRect, Stop } from 'react-native-svg';

import type { TileMetrics } from '../client/rackModel.ts';
import type { TableLayout } from '../client/tableLayout.ts';
import { useOkeySkin, useOkeyTheme } from './skin.ts';

const FELT = require('../../../../../../assets/games/textures/felt.jpg') as number;
const ORNAMENT = require('../../../../../../assets/okey/ornament.png') as number;

/** The table without anything on it: the cloth of the theme to all four corners of the screen, no frame and no line around it, light in the middle. The fields of 101 lie on it (`GrowingCloth`). */
function TableClothBase({ layout }: { layout: Pick<TableLayout, 'width' | 'height' | 'grid' | 'pile'> }) {
  const a = useOkeyTheme();
  const id = useId().replace(/:/g, '');
  const { width, height, grid } = layout;
  const flower = Math.min(height * 0.62, 330);
  const [light, mid, dark] = a.cloth;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: mid }]} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`g${id}`} cx="50%" cy="32%" rx="78%" ry="105%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={light} /><Stop offset="0.58" stopColor={mid} /><Stop offset="1" stopColor={dark} />
          </RadialGradient>
        </Defs>
        <SvgRect x={0} y={0} width={width} height={height} fill={`url(#g${id})`} />
      </Svg>
      <Image source={FELT} style={{ position: 'absolute', width, height, opacity: a.felt }} resizeMode="cover" />
      {grid ? null : <Image source={ORNAMENT} tintColor={a.line} style={{ position: 'absolute', left: (width - flower) / 2, top: layout.pile.y + layout.pile.h / 2 - flower / 2, width: flower, height: flower, opacity: 0.16 }} />}
    </View>
  );
}
export const TableCloth = memo(TableClothBase);

/** My rack, closed on every side: a rounded body, two sunk wells for the tiles and a bright lip under each. */
function RackBodyBase({ m }: { m: TileMetrics }) {
  const { rack: k } = useOkeySkin();
  const { rackW, rackH, cap, lip, stepY } = m;
  const inner = { left: cap - 2, width: rackW - cap * 2 + 4 };
  const well = stepY - lip - 2;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.under, { borderRadius: 17 }]} />
      <LinearGradient colors={[...k.body]} locations={[0, 0.45, 1]} style={[StyleSheet.absoluteFill, styles.body, { borderColor: k.ring }]} />
      <View style={[styles.shine, { backgroundColor: k.shine }]} />
      {[0, 1].map((row) => (
        <View key={row}>
          <LinearGradient colors={[...k.well]} style={[styles.well, inner, { top: m.top + row * stepY, height: well }]}>
            <LinearGradient colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']} style={styles.inset} />
          </LinearGradient>
          <LinearGradient colors={[...k.lip]} locations={[0, 0.55, 1]} style={[styles.lip, inner, { top: m.top + row * stepY + well, height: lip }]} />
        </View>
      ))}
    </View>
  );
}
export const RackBody = memo(RackBodyBase);

const styles = StyleSheet.create({
  under: { position: 'absolute', left: 1, right: 1, top: 4, bottom: -4, backgroundColor: 'rgba(0,0,0,0.32)' },
  body: { borderRadius: 16, borderWidth: 1.5 },
  shine: { position: 'absolute', left: 14, right: 14, top: 2, height: 1.2, borderRadius: 1, opacity: 0.8 },
  well: { position: 'absolute', borderRadius: 7, overflow: 'hidden' },
  inset: { position: 'absolute', left: 0, right: 0, top: 0, height: 9 },
  lip: { position: 'absolute', borderRadius: 3 },
});
