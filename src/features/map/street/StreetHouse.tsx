import { memo } from 'react';
import { Image, Pressable, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { useTheme, withAlpha } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { chimneyOf, isDay, type SkyHour } from '../engine/sky';
import { floorBand, pictureOf, type StreetHome } from '../engine/street';
import { STREET_PICTURES } from './pictures';
import { Smoke } from './StreetLife';

interface Props {
  /** The home; null: empty ground. */
  home: StreetHome | null;
  id: string;
  step: number;
  /** Somebody is at home: light in the windows at night; by day an open door, open curtains and smoke over the chimney. */
  lit: boolean;
  hour: SkyHour;
  clock: SharedValue<number>;
  label: string;
  /** Where its owner is, on a note at the house. */
  note?: string;
  /** The owner's face at their window: they live in an apartment, or their avatar is not drawn. */
  face?: { name: string; uri: string | null; ring: boolean } | null;
  onPress: () => void;
}

/** One house of the street with its garden: a picture of the evening or of the day, and what says that somebody is in laid over it; in an apartment building only on the owner's floor. */
export const StreetHouse = memo(function StreetHouse({ home, id, step, lit, hour, clock, label, note, face, onPress }: Props) {
  const { colors } = useTheme();
  const day = isDay(hour);
  const picture = home ? pictureOf(home, id, day) : null;
  const chimney = picture && day && lit ? chimneyOf(picture.house) : null;
  const band = home && home.floor !== null ? floorBand(home.floors, home.floor) : null;
  const all = { width: step, height: step } as const;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={all}>
      <Image source={STREET_PICTURES[picture?.house ?? (day ? 'free_day' : 'free')]} style={all} fadeDuration={0} />
      {picture && lit ? (
        band ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: band.from * step, height: (band.to - band.from) * step, overflow: 'hidden' }}>
            <Image source={STREET_PICTURES[picture.light]} style={[all, { position: 'absolute', left: 0, bottom: -band.from * step }]} fadeDuration={0} />
          </View>
        ) : (
          <Image source={STREET_PICTURES[picture.light]} style={[all, { position: 'absolute' }]} fadeDuration={0} />
        )
      ) : null}
      {chimney ? <View pointerEvents="none" style={{ position: 'absolute', left: chimney.x * step, bottom: chimney.y * step, width: 0, height: 0 }}><Smoke clock={clock} color={colors.street[hour].smoke} /></View> : null}
      {home ? null : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: step * 0.2, alignItems: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: withAlpha(colors.background, 0.55) }}>
            <Icon name="plus" size={28} color={colors.primary} />
          </View>
        </View>
      )}
      {face ? (
        <View style={{ position: 'absolute', bottom: (band ? band.middle : 0.17) * step - 23, left: step * (band ? 0.5 : 0.62) - 23 }}>
          <Avatar name={face.name} userId={id} uri={face.uri} size={46} ring={face.ring} />
        </View>
      ) : null}
      {note ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: step * 0.22, alignItems: 'center' }}>
          <View style={{ maxWidth: step * 0.6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.inverse, transform: [{ rotate: '-3deg' }] }}>
            <Text variant="captionStrong" numberOfLines={2} style={{ color: colors.onInverse, textAlign: 'center' }}>{note}</Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
});
