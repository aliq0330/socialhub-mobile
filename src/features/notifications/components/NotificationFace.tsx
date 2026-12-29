import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Avatar, Icon, IconBox } from '@/shared/components';

import { notificationLook } from '../domain/notificationView';
import type { ChatNotification } from '@/features/chat/public';

/** In front of a notification: the person who did it with a small sign of what it is, or the sign alone when nobody did it. */
export function NotificationFace({ notification: n, size = 44 }: { notification: ChatNotification; size?: number }) {
  const { colors } = useTheme();
  const look = notificationLook(n.type);
  const color = look.accent === 'neutral' ? colors.neutralAccent : colors.accents[look.accent];
  if (!n.actor) return <IconBox icon={look.icon} color={color} size={size} />;
  return (
    <View style={{ width: size, height: size }}>
      <Avatar name={n.actor.displayName ?? n.actor.username} userId={n.actor.id} uri={n.actor.avatarUrl} size={size} />
      <View style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.surface, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={look.icon} size={11} color={colors.onAccent} />
      </View>
    </View>
  );
}
