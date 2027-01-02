import { Image, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';

import { PLACES } from '../mapPictures';

const createStyles = (t: Theme) => ({
  box: { overflow: 'hidden' as const, backgroundColor: t.colors.surfaceRaised, flexDirection: 'row' as const, flexWrap: 'wrap' as const },
});

/** The place of a match as a picture; a surprise shows all places side by side. Purely to look at: the name always stands beside it. */
export function PlacePicture({ gameId, place, width, height, radius }: { gameId: string; place: string; width: number; height: number; radius: number }) {
  const styles = useStyles(createStyles);
  const all = PLACES[gameId] ?? {};
  const one = all[place];
  const shown = one ? [one] : Object.values(all).slice(0, 4);
  const many = shown.length > 1;
  return (
    <View style={[styles.box, { width, height, borderRadius: radius }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((source, i) => <Image key={i} source={source} resizeMode="cover" style={{ width: many ? width / 2 : width, height: many ? height / 2 : height }} />)}
    </View>
  );
}
