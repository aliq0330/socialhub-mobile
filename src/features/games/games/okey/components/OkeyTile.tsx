import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { FONT_EXTRABOLD } from '@/core/theme';

import type { Okey, TileId } from '../engine/tiles.ts';
import { faceOf, isFalseOkey, isWild, printedFace } from '../engine/tiles.ts';
import { TILE, TILE_INK } from './art.ts';
import { Paw } from './OkeyIcon.tsx';
import { useOkeySkin } from './skin.ts';

export interface TileBox { w: number; h: number }

interface Props {
  id: TileId;
  okey: Okey;
  box: TileBox;
  selected?: boolean;
  /** "İşlek": the tile can be added to a meld on the table (assisted tables only). Drawn as a red bullseye where the paw is. */
  islek?: boolean;
}

const digits = (value: number, size: number) => ({ fontFamily: FONT_EXTRABOLD, fontSize: size, lineHeight: Math.round(size * 1.16), letterSpacing: value >= 10 ? -size * 0.085 : -size * 0.02 });
const STOPS = [0, 0.55, 1] as const;
const edgeOf = (h: number): number => Math.max(2, Math.round(h * 0.065));
const roundOf = (w: number): number => Math.max(3, Math.round(w * 0.15));

/** One Okey tile standing in the rack or lying beside the cloth: a white body with a lower edge, a large number, a paw in its colour. The real okey is golden, the false okey a star. */
function OkeyTileBase({ id, okey, box, selected, islek }: Props) {
  const { tile: look } = useOkeySkin();
  const wild = isWild(id, okey);
  const fake = isFalseOkey(id);
  const face = printedFace(id) ?? faceOf(id, okey);
  const ink = fake || !face ? TILE_INK[1] : TILE_INK[face.color as 0 | 1 | 2 | 3];
  const r = roundOf(box.w);
  const edge = edgeOf(box.h);
  const dot = Math.max(3, Math.round(box.h * 0.13));
  const paw = Math.max(6, Math.round(box.h * 0.27));
  const size = Math.round(Math.min(box.h * 0.56, box.w * 0.7));
  return (
    <View style={{ width: box.w, height: box.h }}>
      {wild ? <View style={[styles.glow, { borderRadius: r + 3 }]} /> : null}
      <View style={[styles.shadow, { borderRadius: r, top: edge * 1.6, bottom: -edge * 0.9 }]} />
      <View style={[styles.all, { borderRadius: r, backgroundColor: wild ? TILE.goldEdge : look.edgeDark }]} />
      <LinearGradient colors={wild ? [...TILE.gold] : [look.face, look.faceMid, look.faceLow]} locations={[...STOPS]} style={[styles.face, { borderRadius: r, bottom: edge }]}>
        {fake || !face ? <Star size={box.w * 0.78} top={box.h * 0.08} /> : (
          <RNText style={[digits(face.value, size), { color: ink, marginTop: Math.round(box.h * 0.01) }]} allowFontScaling={false}>{face.value}</RNText>
        )}
        {islek ? (
          <View style={[styles.dot, styles.bull, { width: dot * 1.7, height: dot * 1.7, borderRadius: dot }]}>
            <View style={{ width: dot * 0.7, height: dot * 0.7, borderRadius: dot, backgroundColor: TILE.islek }} />
          </View>
        ) : fake ? null : <View style={styles.dot}><Paw size={paw} color={ink} /></View>}
      </LinearGradient>
      {selected ? <View style={[styles.picked, { borderRadius: r + 2 }]} /> : null}
    </View>
  );
}
export const OkeyTile = memo(OkeyTileBase);

function Star({ size, top }: { size: number; top: number }) {
  return <RNText style={{ fontSize: Math.round(size), color: TILE_INK[1], lineHeight: Math.round(size * 1.12), marginTop: Math.round(top) }} allowFontScaling={false}>★</RNText>;
}

/** A tile laid on the 101 cloth: it fills its cell, only the number counts. The real okey lies face down and white with a paw (the owner, 2027-01-01), the false okey shows its star. */
function LaidTileBase({ face, okey, w, h }: { face: { color: number; value: number } | null; okey: boolean; w: number; h: number }) {
  const { tile: look } = useOkeySkin();
  const size = Math.round(Math.min(h * 0.82, w * 0.92));
  // two digits are as tall as one, only closer together
  const narrow = face !== null && face.value >= 10 ? 0.8 : 1;
  return (
    <View style={[styles.laid, { width: w, height: h, borderBottomColor: look.edgeDark }]}>
      <LinearGradient colors={[look.face, look.faceMid, look.faceLow]} locations={[...STOPS]} style={StyleSheet.absoluteFill} />
      {okey ? <View style={[styles.turned, { borderColor: look.edgeDark }]}><Paw size={Math.round(Math.min(w, h) * 0.62)} color={look.edgeDark} /></View> : <RNText numberOfLines={1} style={[digits(face?.value ?? 1, size), { lineHeight: Math.round(h * 0.98), color: face ? TILE_INK[face.color as 0 | 1 | 2 | 3] : TILE_INK[1], width: w * 1.5, textAlign: 'center', transform: [{ scaleX: narrow }] }]} allowFontScaling={false}>
        {face ? face.value : '★'}
      </RNText>}
    </View>
  );
}
export const LaidTile = memo(LaidTileBase);

/** A face-down tile: the draw pile, or the golden back of the okey on my rack. */
function TileBackBase({ box, gold = false, selected = false }: { box: TileBox; gold?: boolean; selected?: boolean }) {
  const { tile: look, back } = useOkeySkin();
  const r = roundOf(box.w);
  const edge = edgeOf(box.h);
  const rim = Math.max(2, Math.round(box.w * 0.07));
  return (
    <View style={{ width: box.w, height: box.h }}>
      {gold ? <View style={[styles.glow, { borderRadius: r + 3 }]} /> : null}
      <View style={[styles.shadow, { borderRadius: r, top: edge * 1.6, bottom: -edge * 0.9 }]} />
      <View style={[styles.all, { borderRadius: r, backgroundColor: gold ? TILE.goldEdge : look.edgeDark }]} />
      <View style={[styles.face, { borderRadius: r, bottom: edge, backgroundColor: gold ? TILE.gold[0] : look.face, padding: rim, alignItems: 'stretch' }]}>
        <LinearGradient colors={gold ? [...TILE.goldBack] : [...back]} style={[styles.back, { borderRadius: Math.max(1, r - 2), borderColor: gold ? TILE.goldLine : look.backLine }]}>
          <Paw size={Math.round(box.h * 0.4)} color={gold ? TILE.goldPaw : look.backLine} opacity={0.8} />
        </LinearGradient>
      </View>
      {selected ? <View style={[styles.picked, { borderRadius: r + 2 }]} /> : null}
    </View>
  );
}
export const TileBack = memo(TileBackBase);

const styles = StyleSheet.create({
  all: { ...StyleSheet.absoluteFill },
  glow: { position: 'absolute', left: -3, right: -3, top: -3, bottom: -3, backgroundColor: TILE.goldGlow, opacity: 0.3 },
  shadow: { position: 'absolute', left: 1, right: -1, backgroundColor: TILE.shadow, opacity: 0.34 },
  face: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  back: { flex: 1, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', bottom: '5%' },
  bull: { borderWidth: 1.5, borderColor: TILE.islek, backgroundColor: TILE.white, alignItems: 'center', justifyContent: 'center' },
  picked: { position: 'absolute', left: -2.5, right: -2.5, top: -2.5, bottom: -2.5, borderWidth: 2.5, borderColor: TILE.select },
  turned: { position: 'absolute', left: 1.2, right: 1.2, top: 1.2, bottom: 1, borderWidth: 0.8, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  laid: { borderRadius: 2.5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1 },
});
