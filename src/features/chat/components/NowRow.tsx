import { Image, Pressable, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { venueCardArt } from '@/core/venueArt';
import { useFriendPlaces, useFriendsAmong } from '@/features/friends';
import { useTheme, withAlpha } from '@/core/theme';
import { Avatar, Text } from '@/shared/components';

/** Above the conversations: the friends who are inside a venue right now, each in the picture of where they are. */
export function NowRow({ onPress }: { onPress: (userId: string) => void }) {
  const { colors } = useTheme();
  const places = useFriendPlaces();
  const friends = useFriendsAmong(Object.keys(places));
  const here = (friends.data ?? []).filter((f) => places[f.userId]);
  if (here.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
      {here.map((f) => {
        const place = places[f.userId]!;
        const name = f.displayName ?? f.username;
        return (
          <Pressable
            key={f.userId}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${place.venueName}`}
            onPress={() => onPress(f.userId)}
            style={{ width: 100, height: 136, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surface }}
          >
            <Image source={venueCardArt(place.venueId)} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
            <LinearGradient colors={[withAlpha(colors.photoShade, 0.05), withAlpha(colors.photoShade, 0.9)]} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
            <View style={{ position: 'absolute', start: 10, top: 10 }}>
              <Avatar name={name} userId={f.userId} uri={f.avatarUrl} size={34} ring />
            </View>
            <View style={{ position: 'absolute', left: 10, right: 6, bottom: 10 }}>
              <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, color: colors.onPhoto }}>
                {name.split(/\s+/)[0]}
              </Text>
              <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, color: colors.onPhoto }}>
                {place.venueName}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
