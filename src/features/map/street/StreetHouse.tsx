import { memo } from 'react';
import { Image, Pressable, View } from 'react-native';

import { useTheme, withAlpha } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { floorBand, pictureOf, type StreetHome } from '../engine/street';
import { STREET_PICTURES } from './pictures';

interface Props {
  /** The home; null: empty ground. */
  home: StreetHome | null;
  id: string;
  step: number;
  lit: boolean;
  label: string;
  /** Where its owner is, on a note at the house. */
  note?: string;
  /** The owner's face at their window: they live in an apartment, or their avatar is not drawn. */
  face?: { name: string; uri: string | null; ring: boolean } | null;
  onPress: () => void;
}

/** One house of the street with its garden: a picture, the light in the windows laid over it. In an apartment building only the owner's floor shines. */
export const StreetHouse = memo(function StreetHouse({ home, id, step, lit, label, note, face, onPress }: Props) {
  const { colors } = useTheme();
  const picture = home ? pictureOf(home, id) : null;
  const band = home && home.floor !== null ? floorBand(home.floors, home.floor) : null;
  const all = { width: step, height: step } as const;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={all}>
      <Image source={STREET_PICTURES[picture?.house ?? 'free']} style={all} fadeDuration={0} />
      {picture && lit ? (
        band ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: band.from * step, height: (band.to - band.from) * step, overflow: 'hidden' }}>
            <Image source={STREET_PICTURES[picture.light]} style={[all, { position: 'absolute', left: 0, bottom: -band.from * step }]} fadeDuration={0} />
          </View>
        ) : (
          <Image source={STREET_PICTURES[picture.light]} style={[all, { position: 'absolute' }]} fadeDuration={0} />
        )
      ) : null}
      {home ? null : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: step * 0.2, alignItems: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: withAlpha(colors.background, 0.55) }}>
            <Icon name="plus" size={28} color={colors.primary} />
          </View>
        </View>
      )}
      {face ? (
        <View style={{ position: 'absolute', bottom: (band ? band.middle : 0.17) * step - 23, left: step * (band ? 0.5 : 0.62) - 23 }}>
          <Avatar name={face.name} userId={id} uri={face.uri} size={46} ring={face.ring} frame={null} />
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
