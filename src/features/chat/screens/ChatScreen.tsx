import { Stack, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { Icon, LoadingState, ErrorState } from '@/shared/components';

import { ChatRoomView } from '../components/ChatRoomView';
import { useConversationDetail } from '../hooks/chatQueries';

/** Route screen for a direct or group conversation: loads who is in it, then shows the shared room view. */
export function ChatScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const router = useRouter();
  const me = useCurrentUserId();
  const detail = useConversationDetail(conversationId);
  const data = detail.data;

  if (detail.isPending) return <LoadingState layout="list" count={5} />;
  if (detail.isError || !data) return <ErrorState message={detail.error?.message} onRetry={() => void detail.refetch()} />;

  const isGroup = data.type !== 'direct';
  const other = isGroup ? undefined : data.members.find((m) => m.userId !== me);
  const title = data.title ?? other?.displayName ?? other?.username ?? t('messages.room.title');
  const info = () => {
    if (isGroup) router.push(ROUTES.chatInfo(conversationId));
  };

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('messages.room.searchInChat')} onPress={() => router.push(ROUTES.chatSearch(conversationId))} hitSlop={10}>
                <Icon name="search-outline" size={22} />
              </Pressable>
              {isGroup ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('messages.room.info')} onPress={info} hitSlop={10}>
                  <Icon name="information-circle-outline" size={24} />
                </Pressable>
              ) : null}
            </View>
          ),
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
