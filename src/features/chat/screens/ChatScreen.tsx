import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { GameLookHeader } from '@/core/navigation';
import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { useFriendPlaces, useFriendsAmong } from '@/features/friends';
import { ChatGroundProvider, useTheme } from '@/core/theme';
import { IconButton, LoadingState, ErrorState, Screen, Text } from '@/shared/components';

import { ConversationFace } from '../components/ConversationRow';
import { ChatRoomView } from '../components/ChatRoomView';
import { parseLook } from '../domain/chatLook';
import { chatOpened } from '../domain/openChat';
import { useConversationDetail } from '../hooks/chatQueries';

/** Route screen for a direct or group conversation: loads who is in it, then shows the shared room view. */
export function ChatScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const router = useRouter();
  const me = useCurrentUserId();
  const detail = useConversationDetail(conversationId);
  const data = detail.data;
  const otherId = data?.type === 'direct' ? data.members.find((m) => m.userId !== me)?.userId : undefined;
  const friends = useFriendsAmong(otherId ? [otherId] : []);
  const places = useFriendPlaces();
  const { colors } = useTheme();
  useEffect(() => chatOpened(conversationId), [conversationId]);

  if (detail.isPending) return <Screen><LoadingState layout="list" count={5} /></Screen>;
  if (detail.isError || !data) return <Screen><ErrorState message={detail.error?.message} onRetry={() => void detail.refetch()} /></Screen>;

  const isGroup = data.type !== 'direct';
  const other = isGroup ? undefined : data.members.find((m) => m.userId !== me);
  const title = data.title ?? other?.displayName ?? other?.username ?? t('messages.room.title');
  const look = parseLook(data.look);
  const place = other ? places[other.userId] : undefined;
  const online = other ? friends.data?.[0]?.online === true : false;
  const status = isGroup ? t('messages.room.members', { count: data.members.length }) : [place?.here, online ? t('messages.room.online') : null].filter(Boolean).join(' · ');

  return (
    <ChatGroundProvider ground={look.ground}>
      <GameLookHeader />
      <Stack.Screen
        options={{
          title,
          headerTitle: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={title}
              accessibilityHint={t('messages.room.infoHint')}
              onPress={() => router.push(ROUTES.chatInfo(conversationId))}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}
            >
              <ConversationFace conversation={{ id: conversationId, type: data.type, title, avatarUrl: other?.avatarUrl ?? null, otherUserId: other?.userId ?? null, online }} size={40} />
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
        look={look}
        readOnlyReason={data.closedAt ? t('messages.room.closed') : null}
      />
    </ChatGroundProvider>
  );
}
