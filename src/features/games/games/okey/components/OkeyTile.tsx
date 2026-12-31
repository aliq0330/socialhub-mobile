import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { FONT_EXTRABOLD } from '@/core/theme';

import type { Okey, TileId } from '../engine/tiles.ts';
import { faceOf, isFalseOkey, isWild, printedFace } from '../engine/tiles.ts';
import { TILE, TILE_INK } from './art.ts';
import { useOkeySkin } from './skin.ts';

export interface TileBox { w: number; h: number }

interface Props {
  id: TileId;
  okey: Okey;
  box: TileBox;
  selected?: boolean;
  /** "İşlek": the tile can be added to a meld on the table (assisted tables only). Drawn as a red bullseye where the dot is. */
  islek?: boolean;
}

const digits = (value: number, size: number) => ({ fontFamily: FONT_EXTRABOLD, fontSize: size, lineHeight: Math.round(size * 1.16), letterSpacing: value >= 10 ? -size * 0.075 : 0 });

/** One Okey tile standing in the rack or lying beside the cloth: an ivory body with a lower edge, a large number, a dot in its colour. The real okey is golden, the false okey a star. */
function OkeyTileBase({ id, okey, box, selected, islek }: Props) {
  const { tile: look } = useOkeySkin();
  const wild = isWild(id, okey);
  const fake = isFalseOkey(id);
  const face = printedFace(id) ?? faceOf(id, okey);
  const ink = fake || !face ? TILE_INK[1] : TILE_INK[face.color as 0 | 1 | 2 | 3];
  const r = Math.max(3, Math.round(box.w * 0.14));
  const edge = Math.max(2, Math.round(box.h * 0.065));
  const dot = Math.max(3, Math.round(box.h * 0.13));
  const size = Math.round(Math.min(box.h * 0.46, box.w * 0.6));
  return (
    <View style={{ width: box.w, height: box.h }}>
      <View style={[styles.shadow, { borderRadius: r, top: edge * 1.6, bottom: -edge * 0.9 }]} />
      <View style={[styles.all, { borderRadius: r, backgroundColor: wild ? TILE.goldEdge : look.edgeDark }]} />
      <LinearGradient colors={wild ? [TILE.goldA, TILE.goldB] : [look.face, look.faceLow]} style={[styles.face, { borderRadius: r, bottom: edge }]}>
        {fake || !face ? <Star size={box.w * 0.72} top={box.h * 0.1} /> : (
          <RNText style={[digits(face.value, size), { color: ink, marginTop: Math.round(box.h * 0.055) }]} allowFontScaling={false}>{face.value}</RNText>
        )}
        {islek ? (
          <View style={[styles.dot, styles.bull, { width: dot * 1.7, height: dot * 1.7, borderRadius: dot }]}>
            <View style={{ width: dot * 0.7, height: dot * 0.7, borderRadius: dot, backgroundColor: TILE.islek }} />
          </View>
        ) : fake ? null : <View style={[styles.dot, { width: dot, height: dot, borderRadius: dot, backgroundColor: ink }]} />}
      </LinearGradient>
      {selected ? <View style={[styles.picked, { borderRadius: r + 2 }]} /> : null}
    </View>
  );
}
export const OkeyTile = memo(OkeyTileBase);

function Star({ size, top }: { size: number; top: number }) {
  return <RNText style={{ fontSize: Math.round(size), color: TILE_INK[1], lineHeight: Math.round(size * 1.12), marginTop: Math.round(top) }} allowFontScaling={false}>★</RNText>;
}

/** A tile laid on the 101 cloth: it fills its cell, only the number counts. It looks as on the rack: the real okey golden with its own number, the false okey a star. */
function LaidTileBase({ face, okey, w, h }: { face: { color: number; value: number } | null; okey: boolean; w: number; h: number }) {
  const { tile: look } = useOkeySkin();
  const size = Math.round(Math.min(h * 0.82, w * 0.92));
  // two digits are as tall as one, only closer together
  const narrow = face !== null && face.value >= 10 ? 0.8 : 1;
  return (
    <View style={[styles.laid, { width: w, height: h, borderBottomColor: okey ? TILE.goldEdge : look.edgeDark }]}>
      <LinearGradient colors={okey ? [TILE.goldA, TILE.goldB] : [look.face, look.faceLow]} style={StyleSheet.absoluteFill} />
      <RNText numberOfLines={1} style={[digits(face?.value ?? 1, size), { lineHeight: Math.round(h * 0.98), color: face ? TILE_INK[face.color as 0 | 1 | 2 | 3] : TILE_INK[1], width: w * 1.5, textAlign: 'center', transform: [{ scaleX: narrow }] }]} allowFontScaling={false}>
        {face ? face.value : '★'}
      </RNText>
    </View>
  );
}
export const LaidTile = memo(LaidTileBase);

/** A face-down tile (the draw pile). */
export function TileBack({ box }: { box: TileBox }) {
  const { tile: look } = useOkeySkin();
  const r = Math.max(2, Math.round(box.w * 0.14));
  const edge = Math.max(2, Math.round(box.h * 0.065));
  const rim = Math.max(2, Math.round(box.w * 0.07));
  return (
    <View style={{ width: box.w, height: box.h }}>
      <View style={[styles.all, { borderRadius: r, backgroundColor: look.edgeDark }]} />
      <View style={[styles.face, { borderRadius: r, bottom: edge, backgroundColor: look.face, padding: rim, alignItems: 'stretch' }]}>
        <View style={{ flex: 1, borderRadius: Math.max(1, r - 2), backgroundColor: look.back, borderWidth: 1, borderColor: look.backLine }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { ...StyleSheet.absoluteFill },
  shadow: { position: 'absolute', left: 1, right: -1, backgroundColor: TILE.shadow, opacity: 0.34 },
  face: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  dot: { position: 'absolute', bottom: '9%' },
  bull: { bottom: '5%', borderWidth: 1.5, borderColor: TILE.islek, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  picked: { position: 'absolute', left: -2.5, right: -2.5, top: -2.5, bottom: -2.5, borderWidth: 2.5, borderColor: TILE.select },
  laid: { borderRadius: 2.5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1 },
});
