import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import type { Okey, TileId } from '../engine/tiles.ts';
import { faceOf, isFalseOkey, isWild, printedFace } from '../engine/tiles.ts';
import { TILE, TILE_INK } from './art.ts';
import { useOkeySkin } from './skin.ts';

const ISLEK = '#E5252A';

export interface TileBox { w: number; h: number }

interface Props {
  id: TileId;
  okey: Okey;
  box: TileBox;
  selected?: boolean;
  /** Draws the tile as part of a laid-down meld: the number it stands for, not the tile's own print (a wildcard shows its stand-in). */
  stands?: { color: number; value: number } | null;
  dim?: boolean;
  glow?: string | null;
  /** "İşlek": the tile can be added to a meld on the table (assisted tables only). Drawn as a red bullseye where the ring is. */
  islek?: boolean;
}

/** One Okey tile: ivory body with a lower edge for thickness, ink number, a small ring under it. Real okey = red ring; false okey = a star. */
function OkeyTileBase({ id, okey, box, selected, stands, dim, glow, islek }: Props) {
  const { tile: look } = useOkeySkin();
  const wild = isWild(id, okey);
  const fake = isFalseOkey(id);
  const printed = printedFace(id);
  const shown = stands ?? (printed ?? faceOf(id, okey));
  const ink = shown ? TILE_INK[shown.color as 0 | 1 | 2 | 3] : TILE_INK[1];
  const r = Math.max(3, Math.round(box.w * 0.13));
  const edge = Math.max(2, Math.round(box.h * 0.06));
  const fs = Math.round(box.w * (shown && shown.value >= 10 ? 0.5 : 0.62));
  return (
    <View style={[{ width: box.w, height: box.h, opacity: dim ? 0.55 : 1 }, selected && { transform: [{ translateY: -Math.round(box.h * 0.16) }] }]}>
      <View style={[styles.shadow, { borderRadius: r, top: edge, opacity: selected ? 0.35 : 0.5 }]} />
      <View style={[styles.edge, { borderRadius: r, backgroundColor: look.edgeDark }]} />
      <LinearGradient colors={[look.face, look.faceLow]} style={[styles.face, { borderRadius: r, bottom: edge }, selected && { borderWidth: 2, borderColor: TILE.select }, glow ? { borderWidth: 2, borderColor: glow } : null]}>
        {fake ? (
          <RNText style={{ fontSize: Math.round(box.w * 0.62), color: TILE_INK[1], lineHeight: Math.round(box.w * 0.7) }} allowFontScaling={false}>★</RNText>
        ) : (
          <RNText style={{ fontSize: fs, fontWeight: '800', color: ink, letterSpacing: shown && shown.value >= 10 ? -1 : 0, lineHeight: Math.round(fs * 1.12) }} allowFontScaling={false}>
            {shown ? shown.value : ''}
          </RNText>
        )}
        {islek ? (
          <View style={[styles.ring, styles.bull, { width: Math.round(box.w * 0.34), height: Math.round(box.w * 0.34), borderRadius: box.w }]}>
            <View style={{ width: Math.round(box.w * 0.14), height: Math.round(box.w * 0.14), borderRadius: box.w, backgroundColor: ISLEK }} />
          </View>
        ) : (
          <View style={[styles.ring, { width: Math.round(box.w * 0.26), height: Math.round(box.w * 0.26), borderRadius: box.w, borderColor: wild ? TILE.wild : TILE.edge, backgroundColor: wild ? TILE.wild : 'transparent' }]} />
        )}
      </LinearGradient>
    </View>
  );
}
export const OkeyTile = memo(OkeyTileBase);

/** A face-down tile (opponents' racks, the draw pile). */
export function TileBack({ box }: { box: TileBox }) {
  const { tile: look } = useOkeySkin();
  const r = Math.max(2, Math.round(box.w * 0.13));
  const edge = Math.max(2, Math.round(box.h * 0.06));
  return (
    <View style={{ width: box.w, height: box.h }}>
      <View style={[styles.edge, { borderRadius: r, backgroundColor: look.backLine }]} />
      <View style={[styles.face, { borderRadius: r, bottom: edge, backgroundColor: look.back, borderWidth: StyleSheet.hairlineWidth, borderColor: look.backLine }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', left: 1, right: 1, bottom: -2, height: '100%', backgroundColor: TILE.shadow },
  edge: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  face: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', bottom: '9%', borderWidth: 1.5 },
  bull: { borderColor: ISLEK, alignItems: 'center', justifyContent: 'center' },
});
