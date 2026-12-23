import { Stack, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { useFriendPlaces, useFriendsList } from '@/features/friends';
import { useTheme } from '@/core/theme';
import { IconButton, LoadingState, ErrorState, Screen, Text } from '@/shared/components';

import { ConversationFace } from '../components/ConversationRow';
import { ChatRoomView } from '../components/ChatRoomView';
import { useConversationDetail } from '../hooks/chatQueries';

/** Route screen for a direct or group conversation: loads who is in it, then shows the shared room view. */
export function ChatScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const router = useRouter();
  const me = useCurrentUserId();
  const detail = useConversationDetail(conversationId);
  const data = detail.data;
  const friends = useFriendsList();
  const places = useFriendPlaces();
  const { colors } = useTheme();

  if (detail.isPending) return <Screen><LoadingState layout="list" count={5} /></Screen>;
  if (detail.isError || !data) return <Screen><ErrorState message={detail.error?.message} onRetry={() => void detail.refetch()} /></Screen>;

  const isGroup = data.type !== 'direct';
  const other = isGroup ? undefined : data.members.find((m) => m.userId !== me);
  const title = data.title ?? other?.displayName ?? other?.username ?? t('messages.room.title');
  const place = other ? places[other.userId] : undefined;
  const online = other ? friends.data?.find((f) => f.userId === other.userId)?.online === true : false;
  const status = isGroup ? t('messages.room.members', { count: data.members.length }) : [place?.here, online ? t('messages.room.online') : null].filter(Boolean).join(' · ');

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerTitle: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={title}
              onPress={() => (isGroup ? router.push(ROUTES.chatInfo(conversationId)) : other ? router.push(ROUTES.user(other.username)) : undefined)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}
            >
              <ConversationFace conversation={{ id: conversationId, type: data.type, title, avatarUrl: other?.avatarUrl ?? null, otherUserId: other?.userId ?? null }} size={40} ring={online} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 15, fontWeight: '700' }}>
                  {title}
                </Text>
                {status ? (
                  <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, color: online ? colors.success : colors.textSecondary }}>
                    {status}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ),
          headerRight: () => <IconButton icon="search" label={t('messages.room.searchInChat')} onPress={() => router.push(ROUTES.chatSearch(conversationId))} />,
        }}
      />
      <ChatRoomView
        conversationId={conversationId}
        isGroup={isGroup}
        myRole={data.myRole}
        members={data.members}
        readOnlyReason={data.closedAt ? t('messages.room.closed') : null}
      />
    </>
  );
}
