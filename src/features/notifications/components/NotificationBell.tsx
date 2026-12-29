import { router } from 'expo-router';
import { useContext } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { HeaderOverPictureContext } from '@/core/screens/headerContext';
import { IconButton } from '@/shared/components';

import { useInboxCounts } from '@/features/chat/public';

/** Home header action: opens the notification inbox; a lime bubble counts what is unread. */
export function NotificationBell() {
  const t = useT();
  const unread = useInboxCounts().data?.notifications ?? 0;
  const overPicture = useContext(HeaderOverPictureContext);
  return (
    <IconButton
      icon="bell"
      variant={overPicture ? 'glass' : 'outline'}
      label={unread > 0 ? t('home.header.notificationsUnread', { count: unread }) : t('home.header.notifications')}
      count={unread}
      onPress={() => router.push(ROUTES.chatNotifications)}
    />
  );
}
