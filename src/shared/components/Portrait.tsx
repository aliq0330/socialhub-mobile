import { memo, useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import type { Portrait as Layers } from '@/core/faces';
import { packedPicture, PORTRAIT_PACKS } from '@/core/packs';

/** Addresses that are already known: a list that scrolls back shows its faces at once. */
const known = new Map<string, string>();
const address = async (file: string): Promise<string> => known.get(file) ?? packedPicture(PORTRAIT_PACKS, `portraits/${file}.webp`).then((p) => (known.set(file, p.uri), p.uri));

/** The pictures reach from over a tall hairdo down to the collar; the round shows the head larger. */
const ZOOM = 1.24;
const LIFT = 0.1;

/** Somebody's own avatar as a round picture: skin, top and hair laid over each other (`avatar/creator3d/engine/portrait.ts`). All of them appear together. */
export const Portrait = memo(function Portrait({ layers, size }: { layers: Layers; size: number }) {
  const [, arrived] = useState(0);
  const waiting = layers.some((l) => !known.has(l.file));
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    // a picture that cannot be read leaves the others: `allSettled`
    void Promise.allSettled(layers.map((l) => address(l.file))).then(() => {
      if (alive) arrived((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [layers, waiting]);
  // without its lowest picture (the head) there is nothing to show
  if (!known.has(layers[0]?.file ?? '')) return null;
  const side = size * ZOOM;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: side, height: side, left: (size - side) / 2, top: (size - side) / 2 + size * LIFT * 0.5 }}>
      {layers.map((l) => {
        const uri = known.get(l.file);
        return uri ? (
          <Image key={l.file} source={{ uri }} fadeDuration={0} accessibilityIgnoresInvertColors style={{ position: 'absolute', width: side, height: side, ...(l.tint ? { tintColor: l.tint } : null) }} />
        ) : null;
      })}
    </View>
  );
});
