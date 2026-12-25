import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Avatar, SectionHeader, Text } from '@/shared/components';

import { useFriends } from '../hooks/friendQueries';

/** Home contribution: the friends who are online right now, as a row of avatars (hidden when nobody is). They stand first in the first page of my friends. */
export function OnlineFriendsSection() {
  const t = useT();
  const friends = useFriends();
  const online = friends.data?.filter((f) => f.online) ?? [];
  if (online.length === 0) return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('home.friends.title')} actionLabel={t('home.links.all')} onActionPress={() => router.push(ROUTES.friends)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 19, paddingVertical: 3, gap: 10 }}>
        {online.map((f) => {
          const name = f.displayName ?? f.username;
          return (
            <Pressable key={f.userId} accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(ROUTES.user(f.username))} style={{ width: 62, alignItems: 'center', gap: 6 }}>
              <Avatar name={name} userId={f.userId} size={56} uri={f.avatarUrl} ring />
              <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, fontWeight: '600', maxWidth: 62 }}>
                {name.split(/\s+/)[0]}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
