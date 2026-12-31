import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { formatAge, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { useNotificationText } from '../hooks/useNotificationText';
import type { ChatNotification } from '@/features/chat/public';
import { NotificationFace } from './NotificationFace';

interface Props {
  notification: ChatNotification;
  onPress(): void;
  onLongPress(): void;
  /** Buttons under the sentence (yes and no to a friend request). They sit beside the pressable part, not in it. */
  actions?: ReactNode;
}

/** One line of the bell list: who, what, when, and a lime dot until it is read. */
export function NotificationRow({ notification: n, onPress, onLongPress, actions }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const { text, place } = useNotificationText()(n);
  const age = formatAge(n.createdAt);
  return (
    <View style={{ paddingVertical: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}
      >
        <NotificationFace notification={n} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={3} style={n.readAt === null ? undefined : { fontWeight: '600' }}>
            {text}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
            {place ? t('messages.notifications.placeAge', { place, age }) : age}
          </Text>
        </View>
        {n.readAt === null ? <View accessibilityLabel={t('messages.notifications.groupNew')} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
      </Pressable>
      {actions ? <View style={{ flexDirection: 'row', gap: 8, paddingStart: 58, paddingBottom: 10 }}>{actions}</View> : null}
    </View>
  );
}
