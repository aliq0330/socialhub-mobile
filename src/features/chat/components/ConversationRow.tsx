import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Avatar, ListItem, Text } from '@/shared/components';
import { formatRelativeTime } from '@/shared/utils';

import type { Conversation } from '../types';

export function ConversationRow({ conversation }: { conversation: Conversation }) {
  const { colors } = useTheme();
  const unread = conversation.unreadCount > 0;
  return (
    <ListItem
      title={conversation.title}
      subtitle={conversation.lastMessage}
      leading={<Avatar name={conversation.title} size={48} online={conversation.online} />}
      trailing={
        <>
          <Text variant="caption" tone={unread ? 'accent' : 'muted'}>
            {formatRelativeTime(conversation.lastMessageAt)}
          </Text>
          {unread ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                borderRadius: 10,
                paddingHorizontal: 6,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="captionStrong" tone="onPrimary" style={{ fontSize: 11, lineHeight: 14 }}>
                {conversation.unreadCount}
              </Text>
            </View>
          ) : null}
        </>
      }
    />
  );
}
