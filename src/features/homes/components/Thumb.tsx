import { memo, useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { HOMES_PICTURES, packedPicture } from '@/core/packs';
import { useTheme } from '@/core/theme';

/** Addresses that are already known: a list that scrolls back shows its pictures at once. */
const known = new Map<string, string>();

/** The picture of a piece (`p-`), a surface (`s-`) or a design (`t-`), made by `tools/homes/thumbs.cjs` with the home's own renderer. */
function ThumbBase({ id, size, height = size }: { id: string; size: number; height?: number }) {
  const { colors } = useTheme();
  const [uri, setUri] = useState(known.get(id));
  useEffect(() => {
    let alive = true;
    const had = known.get(id);
    setUri(had);
    if (!had) {
      packedPicture(HOMES_PICTURES, `thumbs/${id}.jpg`).then(
        (p) => {
          known.set(id, p.uri);
          if (alive) setUri(p.uri);
        },
        () => undefined, // without its picture a tile still has its name
      );
    }
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <View style={{ width: size, height, overflow: 'hidden', backgroundColor: colors.surfaceSecondary }} pointerEvents="none">
      {uri ? <Image source={{ uri }} fadeDuration={0} resizeMode="cover" style={{ width: size, height }} accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}
export const Thumb = memo(ThumbBase);
