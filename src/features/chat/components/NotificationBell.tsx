import { router } from 'expo-router';
import { useContext } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { HeaderOverPictureContext } from '@/core/screens/headerContext';
import { IconButton } from '@/shared/components';

import { useNotifications } from '../hooks/chatQueries';

/** Home header action: opens the notification inbox; a lime dot shows when something is unread. */
export function NotificationBell() {
  const t = useT();
  const query = useNotifications();
  const unread = query.data?.filter((n) => n.readAt === null).length ?? 0;
  const overPicture = useContext(HeaderOverPictureContext);
  return (
    <IconButton
      icon="bell"
      variant={overPicture ? 'glass' : 'outline'}
      label={unread > 0 ? t('home.header.notificationsUnread', { count: unread }) : t('home.header.notifications')}
      dot={unread > 0}
      onPress={() => router.push(ROUTES.chatNotifications)}
    />
  );
}
