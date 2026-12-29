import { usePathname, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ROUTES } from '@/core/config';
import { useIsModuleAvailable } from '@/core/modules';
import { useCurrentUserId, useUserSettings } from '@/features/account/public';
import {
  catchUpConversations, chatServices, ConversationFace, isLookingAt, isQuietPlace, knownConversation, newestIncoming, refreshInbox, staleAfter, syncConversations,
  usePreview, type ChatNotification, type Conversation,
} from '@/features/chat/public';

import { notificationRoute } from '../domain/notificationView';
import { useNotificationText } from '../hooks/useNotificationText';
import { manifest } from '../manifest';
import { PhoneRuntime } from '../phone/PhoneRuntime';
import { InboxBanner, type BannerContent } from './InboxBanner';
import { NotificationFace } from './NotificationFace';

type Arrived = { kind: 'message'; conversation: Conversation } | { kind: 'notification'; notification: ChatNotification };

/** A burst of messages is one refresh. */
const COALESCE_MS = 400;

/**
 * Mounted once over the whole app for a signed-in person. The database announces on my private `inbox:<id>` topic that a conversation changed or
 * a notification was written; this keeps the lists and badges fresh on every screen and shows a banner for what just arrived. The topic is only
 * a hint: after a reconnect and when the app comes back to the front everything is asked again.
 */
export function InboxRuntime() {
  const news = useIsModuleAvailable(manifest.id);
  const chat = useIsModuleAvailable('chat');
  return (
    <>
      {news || chat ? <Runtime newsOn={news} chatOn={chat} /> : null}
      {news ? <PhoneRuntime /> : null}
    </>
  );
}

/** The line is one for both: with one of the two modules off, only the other's things are fetched and announced. */
function Runtime({ newsOn, chatOn }: { newsOn: boolean; chatOn: boolean }) {
  const userId = useCurrentUserId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const prefs = useUserSettings().data?.notificationPreferences;
  const textOf = useNotificationText();
  const preview = usePreview(userId);
  const [arrived, setArrived] = useState<Arrived | null>(null);

  // The subscription lives as long as the session; what is on screen and what is switched on is read when something arrives.
  const now = useRef({ pathname, prefs, newsOn, chatOn });
  now.current = { pathname, prefs, newsOn, chatOn };

  useEffect(() => {
    if (!userId || chatServices.realtime.source === 'mock') return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let conversations = new Map<string, number>();
    /** Something may have been missed: the first connection, a new one, or the app was in the background. */
    let away = false;
    let at: string | null = null;
    let notifications = new Set<string>();
    const shown = new Map<string, number>();

    const settle = async () => {
      timer = null;
      const [chats, news] = [conversations, notifications];
      conversations = new Map();
      notifications = new Set();
      const behind = away;
      away = false;
      refreshInbox(queryClient);
      if (behind && now.current.chatOn) at = await catchUpConversations(queryClient, at);
      // Only the chats that were named, and not one whose row says it already (my own message, or read on this phone).
      const stale = !now.current.chatOn ? [] : [...chats].filter(([id, seq]) => {
        const row = knownConversation(queryClient, id);
        return !row || seq === 0 || (row.lastMessageSeq ?? 0) < seq || row.unreadCount > 0;
      });
      const changed = await syncConversations(queryClient, stale.map(([id]) => id));
      if (!live) return undefined;
      if (AppState.currentState !== 'active' || isQuietPlace(now.current.pathname) || now.current.prefs?.push === false) return;

      if (news.size > 0 && now.current.newsOn) {
        const page = await chatServices.chat.listNotifications();
        const fresh = page.ok ? page.value.find((n) => news.has(n.id) && n.readAt === null) : undefined;
        if (live && fresh && !isLookingAt(now.current.pathname, notificationRoute(fresh), [ROUTES.chatNotifications])) return setArrived({ kind: 'notification', notification: fresh });
      }
      if (chats.size > 0 && now.current.chatOn) {
        const next = newestIncoming(changed, chats, userId, shown);
        if (!live || !next) return undefined;
        shown.set(next.id, next.lastMessageSeq ?? 0);
        const wanted = next.type === 'direct' ? now.current.prefs?.messages : now.current.prefs?.groups;
        if (wanted !== false && !isLookingAt(now.current.pathname, ROUTES.chat(next.id), [ROUTES.messages])) setArrived({ kind: 'message', conversation: next });
      }
      return undefined;
    };
    const soon = () => {
      timer ??= setTimeout(() => void settle(), COALESCE_MS);
    };

    const stop = chatServices.realtime.subscribeInbox(userId, {
      onChange: (conversationId, seq) => {
        if (conversationId) conversations.set(conversationId, Math.max(seq, conversations.get(conversationId) ?? 0));
        soon();
      },
      onNotification: (event) => {
        notifications.add(event.id);
        const other = staleAfter(event.type);
        if (other) void queryClient.invalidateQueries({ queryKey: [other] });
        soon();
      },
      onStatus: (status) => {
        if (status !== 'connected') return;
        away = true;
        soon();
      },
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      away = true;
      soon();
    });
    return () => {
      live = false;
      stop();
      appState.remove();
      if (timer) clearTimeout(timer);
      setArrived(null);
    };
  }, [userId, queryClient]);

  if (!arrived || isQuietPlace(pathname)) return null;
  const content: BannerContent =
    arrived.kind === 'message'
      ? {
          key: `${arrived.conversation.id}:${arrived.conversation.lastMessageSeq}`,
          leading: <ConversationFace conversation={arrived.conversation} size={42} />,
          title: arrived.conversation.title,
          text: preview(arrived.conversation),
          route: ROUTES.chat(arrived.conversation.id),
        }
      : (() => {
          const { text, place } = textOf(arrived.notification);
          return { key: arrived.notification.id, leading: <NotificationFace notification={arrived.notification} size={42} />, title: text, text: place, route: notificationRoute(arrived.notification) ?? ROUTES.chatNotifications };
        })();
  const open = (route: string | null) => {
    if (arrived.kind === 'notification') void chatServices.chat.markNotificationsRead([arrived.notification.id]).then(() => refreshInbox(queryClient));
    setArrived(null);
    if (route) router.push(route);
  };
  return <InboxBanner content={content} onOpen={open} onClose={() => setArrived(null)} />;
}
