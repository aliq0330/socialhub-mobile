import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Avatar, SectionHeader, Text } from '@/shared/components';

import { useFriendsList } from '../hooks/friendQueries';

/** Home contribution: the friends who are online right now, as a row of avatars (hidden when nobody is). */
export function OnlineFriendsSection() {
  const t = useT();
  const friends = useFriendsList();
  const online = friends.data?.filter((f) => f.online) ?? [];
  if (online.length === 0) return null;
  return (
    <View>
      <SectionHeader title={t('home.friends.title')} actionLabel={t('home.friends.all')} onActionPress={() => router.push(ROUTES.friends)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
        {online.map((f) => {
          const name = f.displayName ?? f.username;
          return (
            <Pressable key={f.userId} accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(ROUTES.user(f.username))} style={{ width: 58, alignItems: 'center', gap: 6 }}>
              <Avatar name={name} size={56} uri={f.avatarUrl} online />
              <Text variant="caption" numberOfLines={1} style={{ fontSize: 12, lineHeight: 15, fontWeight: '500', maxWidth: 58 }}>
                {name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
