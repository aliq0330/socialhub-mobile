import { memo, useEffect, useState } from 'react';
import { Image, View, type ImageStyle, type StyleProp } from 'react-native';

import { CLOTH_PICTURE_PACKS, packedPicture } from '@/core/packs';

import type { ExtraPictureId } from '../engine/extras';
import type { ClothId } from '../engine/types';

/** A garment, or a style worn on the face (`male_beard_short`). */
export type PictureId = ClothId | ExtraPictureId;

/** Addresses that are already known: a rail that scrolls back shows its pictures at once. */
const known = new Map<PictureId, string>();

/** The picture of a garment or a hairstyle, drawn from its own 3D file by `tools/avatars/pictures/make.mjs`; all of them travel in one pack (`tools/packs.mjs`). */
export const ClothPicture = memo(function ClothPicture({ id, style }: { id: PictureId; style: StyleProp<ImageStyle> }) {
  const [shown, setShown] = useState<{ id: PictureId; uri: string } | null>(null);
  const uri = known.get(id) ?? (shown?.id === id ? shown.uri : undefined);
  useEffect(() => {
    if (known.has(id)) return;
    let alive = true;
    packedPicture(CLOTH_PICTURE_PACKS, `pictures/${id}.webp`).then(
      (p) => {
        known.set(id, p.uri);
        if (alive) setShown({ id, uri: p.uri });
      },
      () => undefined, // without its picture a card still has its name
    );
    return () => {
      alive = false;
    };
  }, [id]);
  if (!uri) return <View style={style as object} />;
  return <Image source={{ uri }} resizeMode="contain" fadeDuration={0} accessibilityIgnoresInvertColors style={style} />;
});
