import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import { attachedIn } from '../domain/attached';
import { applyReactionDelta, toggleMine } from '../domain/reactions';
import { confirmedStatus, highestSeq, lowestSeq, markStatus, mergeMessages, mergeReceipts } from '../domain/messageList';
import { roomLink } from '../domain/roomLink';
import { activeTypers, applyTyping, pruneTyping, shouldSendTyping, type TypingState } from '../domain/typing';
import { chatServices, newMessageId } from '../services';
import type { RealtimeStatus } from '../services/chatService';
import type { ChatMessage, DeliveryStatus, OutgoingMessage, Receipts } from '../types';
import { chatKeys, refreshInbox } from './chatQueries';
import { mirrorMessage } from './useChatMessage';
import { knownConversation, patchConversation, syncConversations } from './conversationSync';

export type RoomLoad = 'loading' | 'ready' | 'error';

const PAGE = 30;
const TYPING_IDLE_MS = 3000;
const SAFETY_NET_MS = 60_000;
/** People who read in the same moment are asked for together. */
const RECEIPT_COALESCE_MS = 800;
/** How often everybody's pointers are read again without a reason. */
const RECEIPTS_AGAIN_MS = 10 * 60_000;
const noReceipts: Receipts = { readUpTo: {}, deliveredUpTo: {} };

export interface SendInput {
  type: OutgoingMessage['type'];
  content?: string | null;
  files?: OutgoingMessage['files'];
  replyTo?: ChatMessage | null;
  mentions?: string[];
  sticker?: OutgoingMessage['sticker'];
  meta?: OutgoingMessage['meta'];
}

/**
 * State of one open conversation: pagination, optimistic send with retry, realtime events, catch-up after a
 * reconnect, typing, and read pointers. The server is the source of truth: a message is "sent" only once
 * `send_message` answered, and anything missed while offline is reloaded by `seq` after the channel reconnects.
 */
export function useChatRoom(conversationId: string, channel = false) {
  const userId = useCurrentUserId();
  const queryClient = useQueryClient();
  const service = chatServices.chat;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [load, setLoad] = useState<RoomLoad>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [connection, setConnection] = useState<RealtimeStatus>('connecting');
  const [typing, setTyping] = useState<TypingState>({});
  const [receipts, setReceipts] = useState<Receipts>(noReceipts);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const messagesRef = useRef<ChatMessage[]>([]);
  const outbox = useRef(new Map<string, OutgoingMessage>());
  const lastRead = useRef(0);
  const lastTypingSent = useRef<number | null>(null);
  const typingStop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subscription = useRef<{ sendTyping(t: boolean): void; close(): void } | null>(null);
  const catchingUp = useRef(false);
  const receiptsReadAt = useRef(0);
  const movedPeople = useRef(new Set<string>());
  const receiptTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const apply = useCallback((update: (current: ChatMessage[]) => ChatMessage[]) => {
    const next = update(messagesRef.current);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const loadReceipts = useCallback(async () => {
    // A community channel has no pointers of others and is in no list of chats.
    if (channel) return;
    receiptsReadAt.current = Date.now();
    const result = await service.receipts(conversationId);
    if (alive.current && result.ok) setReceipts(result.value);
  }, [service, conversationId, channel]);

  /** Somebody read on: only their pointers are asked for, and everybody who did in the same moment is one question. */
  const noteReceipt = useCallback(
    (person: string) => {
      if (channel || person === '' || person === userId) return;
      movedPeople.current.add(person);
      receiptTimer.current ??= setTimeout(() => {
        receiptTimer.current = null;
        const people = [...movedPeople.current];
        movedPeople.current.clear();
        void service.receipts(conversationId, people).then((result) => {
          if (alive.current && result.ok) setReceipts((cur) => mergeReceipts(cur, result.value));
        });
      }, RECEIPT_COALESCE_MS);
    },
    [service, conversationId, userId, channel],
  );

  const markRead = useCallback(() => {
    if (AppState.currentState !== 'active') return;
    const top = highestSeq(messagesRef.current);
    if (top === null && knownConversation(queryClient, conversationId)?.markedUnread) {
      // An empty chat with my own unread mark: opening it takes the mark off.
      patchConversation(queryClient, conversationId, { markedUnread: false });
      void service.markRead(conversationId, 0).then(() => refreshInbox(queryClient));
    }
    if (top === null || top <= lastRead.current) return;
    lastRead.current = top;
    void service.markRead(conversationId, top).then((r) => {
      if (!r.ok) lastRead.current = Math.max(0, top - 1);
      else {
        patchConversation(queryClient, conversationId, { unreadCount: 0, markedUnread: false });
        refreshInbox(queryClient);
      }
    });
  }, [service, conversationId, queryClient]);

  /** Loads everything newer than what is on screen. Used after the first connect and after every reconnect. */
  const catchUp = useCallback(async (missed = true) => {
    if (catchingUp.current) return;
    catchingUp.current = true;
    try {
      for (let guard = 0; guard < 10; guard += 1) {
        const after = highestSeq(messagesRef.current);
        if (after === null) break;
        const page = await service.listMessages(conversationId, { afterSeq: after, limit: 100 });
        if (!page.ok || !alive.current) break;
        if (page.value.items.length) apply((cur) => mergeMessages(cur, page.value.items));
        if (!page.value.hasMore) break;
      }
      markRead();
      if (missed || Date.now() - receiptsReadAt.current > RECEIPTS_AGAIN_MS) void loadReceipts();
    } finally {
      catchingUp.current = false;
    }
  }, [service, conversationId, apply, markRead, loadReceipts]);

  const loadFirstPage = useCallback(async () => {
    setLoad('loading');
    setLoadError(null);
    const page = await service.listMessages(conversationId, { limit: PAGE });
    if (!alive.current) return;
    if (!page.ok) {
      setLoad('error');
      setLoadError(page.error.message);
      return;
    }
    apply((cur) => mergeMessages(cur, page.value.items));
    setHasMore(page.value.hasMore);
    setLoad('ready');
    markRead();
    void loadReceipts();
  }, [service, conversationId, apply, markRead, loadReceipts]);

  const loadOlder = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const before = lowestSeq(messagesRef.current);
    if (before === null) return;
    setLoadingMore(true);
    const page = await service.listMessages(conversationId, { beforeSeq: before, limit: PAGE });
    if (!alive.current) return;
    setLoadingMore(false);
    if (page.ok) {
      apply((cur) => mergeMessages(cur, page.value.items));
      setHasMore(page.value.hasMore);
    }
  }, [service, conversationId, loadingMore, hasMore, apply]);

  // Realtime: one subscription per open conversation, closed on unmount.
  useEffect(() => {
    alive.current = true;
    messagesRef.current = [];
    setMessages([]);
    lastRead.current = 0;
    void loadFirstPage();

    if (!userId) return undefined;
    const sub = chatServices.realtime.subscribeConversation(conversationId, userId, {
      onMessageCreated: (m) => {
        apply((cur) => mergeMessages(cur, [m]));
        if (m.sender?.id !== userId) markRead();
      },
      onMessageUpdated: (m) => {
        apply((cur) => mergeMessages(cur, [m]));
        mirrorMessage(queryClient, messagesRef.current.find((x) => x.id === m.id));
      },
      onReaction: (e) => {
        // My own toggles are applied locally; the event for them would double-count.
        if (e.userId === userId) return;
        apply((cur) => cur.map((m) => (m.id === e.messageId ? { ...m, reactions: applyReactionDelta(m.reactions, e.emoji, e.added) } : m)));
        mirrorMessage(queryClient, messagesRef.current.find((m) => m.id === e.messageId));
      },
      onReceipt: (e) => noteReceipt(e.userId),
      onMembership: () => {
        void queryClient.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
        if (!channel) void syncConversations(queryClient, [conversationId]);
      },
      onTyping: (e) => setTyping((cur) => applyTyping(cur, e.userId, e.typing, Date.now())),
      onStatus: (status) => {
        setConnection(status);
        if (status === 'connected') void catchUp();
      },
    });
    subscription.current = sub;
    const unlink = roomLink.join(conversationId, { change: (messageId, update) => apply((cur) => cur.map((m) => (m.id === messageId ? update(m) : m))) });

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void catchUp();
      } else {
        // Never leave a "typing…" behind on someone else's screen when I leave the app.
        if (lastTypingSent.current !== null) sub.sendTyping(false);
        lastTypingSent.current = null;
      }
    });

    // Safety net: a hint can get lost on its way without the connection noticing.
    const net = setInterval(() => {
      if (AppState.currentState === 'active') void catchUp(false);
    }, SAFETY_NET_MS);

    return () => {
      alive.current = false;
      unlink();
      clearInterval(net);
      if (receiptTimer.current) clearTimeout(receiptTimer.current);
      receiptTimer.current = null;
      movedPeople.current.clear();
      appState.remove();
      if (typingStop.current) clearTimeout(typingStop.current);
      if (lastTypingSent.current !== null) sub.sendTyping(false);
      sub.close();
      subscription.current = null;
    };
    // `conversationId` and `userId` identify the room; the callbacks are stable for them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, userId]);

  // Expire stale typing indicators.
  useEffect(() => {
    if (Object.keys(typing).length === 0) return undefined;
    const timer = setInterval(() => setTyping((cur) => pruneTyping(cur, Date.now())), 1000);
    return () => clearInterval(timer);
  }, [typing]);

  const stopTyping = useCallback(() => {
    if (typingStop.current) clearTimeout(typingStop.current);
    typingStop.current = null;
    if (lastTypingSent.current !== null) subscription.current?.sendTyping(false);
    lastTypingSent.current = null;
  }, []);

  /** Call when the input text changes. Sends at most one event per interval and a stop after idle. */
  const notifyTyping = useCallback(
    (hasText: boolean) => {
      if (!hasText) return stopTyping();
      const now = Date.now();
      if (shouldSendTyping(lastTypingSent.current, now)) {
        subscription.current?.sendTyping(true);
        lastTypingSent.current = now;
      }
      if (typingStop.current) clearTimeout(typingStop.current);
      typingStop.current = setTimeout(stopTyping, TYPING_IDLE_MS);
      return undefined;
    },
    [stopTyping],
  );

  const deliver = useCallback(
    async (outgoing: OutgoingMessage) => {
      const result = await service.send(outgoing);
      if (!alive.current) return;
      if (result.ok) {
        outbox.current.delete(outgoing.clientId);
        setErrors((cur) => {
          const { [outgoing.clientId]: _gone, ...rest } = cur;
          return rest;
        });
        apply((cur) => mergeMessages(cur, [result.value]));
        // The database announces it on my inbox topic too (InboxRuntime); this is for a phone that is not connected right now.
        if (!channel && (knownConversation(queryClient, conversationId)?.lastMessageSeq ?? 0) < (result.value.seq ?? 0)) void syncConversations(queryClient, [conversationId]);
      } else {
        apply((cur) => markStatus(cur, outgoing.clientId, 'failed'));
        setErrors((cur) => ({ ...cur, [outgoing.clientId]: result.error.message }));
      }
    },
    [service, apply, queryClient, conversationId, channel],
  );

  /** Shows the message at once as "sending" (this device only); `deliver` confirms it when the server answers. */
  const stage = useCallback(
    (input: SendInput): OutgoingMessage | null => {
      if (!userId) return null;
      const clientId = newMessageId();
      const outgoing: OutgoingMessage = {
        conversationId,
        type: input.type,
        content: input.content ?? null,
        clientId,
        replyToId: input.replyTo?.id ?? null,
        files: input.files,
        mentions: input.mentions,
        sticker: input.sticker ?? null,
        meta: input.meta,
      };
      outbox.current.set(clientId, outgoing);
      stopTyping();
      const optimistic: ChatMessage = {
        id: clientId, clientId, seq: null, conversationId,
        sender: { id: userId, username: '', displayName: null, avatarUrl: null },
        type: input.type, content: input.content?.trim() || null,
        replyTo: input.replyTo ? { id: input.replyTo.id, seq: input.replyTo.seq ?? 0, type: input.replyTo.type, deleted: false, content: input.replyTo.content?.slice(0, 120) ?? null, senderName: input.replyTo.sender?.displayName ?? input.replyTo.sender?.username ?? null } : null,
        attachments: (input.files ?? []).map((f, i) => ({ id: `${clientId}:${i}`, bucket: '', path: f.uri, name: f.name, mime: f.mime, size: f.size, durationMs: f.durationMs ?? null, width: f.width ?? null, height: f.height ?? null })),
        reactions: [], createdAt: new Date().toISOString(), editedAt: null, deletedAt: null, pinnedAt: null, system: null, gameInvite: null, sticker: input.sticker ?? null, attached: attachedIn(input.meta), status: 'sending',
      };
      apply((cur) => mergeMessages(cur, [optimistic]));
      return outgoing;
    },
    [userId, conversationId, apply, stopTyping],
  );

  /** Several messages in one go: all of them are on the screen at once and leave one after the other, so they arrive in this order. */
  const sendAll = useCallback(
    async (inputs: readonly SendInput[]) => {
      const staged = inputs.map(stage);
      for (const outgoing of staged) if (outgoing) await deliver(outgoing);
    },
    [stage, deliver],
  );
  const send = useCallback((input: SendInput) => sendAll([input]), [sendAll]);

  const retry = useCallback(
    async (clientId: string) => {
      const outgoing = outbox.current.get(clientId);
      if (!outgoing) return;
      apply((cur) => markStatus(cur, clientId, 'sending'));
      await deliver(outgoing);
    },
    [apply, deliver],
  );

  const discard = useCallback(
    (clientId: string) => {
      outbox.current.delete(clientId);
      apply((cur) => cur.filter((m) => m.clientId !== clientId));
    },
    [apply],
  );

  const edit = useCallback(
    async (messageId: string, content: string) => {
      const result = await service.edit(messageId, content);
      if (result.ok) apply((cur) => mergeMessages(cur, [{ ...result.value, reactions: [] }]));
      // The line under the name in the list of chats may have been this message.
      if (result.ok) void syncConversations(queryClient, [conversationId]);
      return result;
    },
    [service, apply, queryClient, conversationId],
  );

  const remove = useCallback(
    async (messageId: string) => {
      const result = await service.remove(messageId);
      if (result.ok) apply((cur) => cur.map((m) => (m.id === messageId ? { ...m, deletedAt: new Date().toISOString(), content: null, attachments: [] } : m)));
      if (result.ok) void syncConversations(queryClient, [conversationId]);
      return result;
    },
    [service, apply, queryClient, conversationId],
  );

  const react = useCallback(
    async (messageId: string, emoji: string) => {
      const before = messagesRef.current;
      apply((cur) => cur.map((m) => (m.id === messageId ? { ...m, reactions: toggleMine(m.reactions, emoji) } : m)));
      const result = await service.toggleReaction(messageId, emoji);
      if (!result.ok) {
        // Roll the optimistic change back.
        apply((cur) => cur.map((m) => (m.id === messageId ? { ...m, reactions: before.find((b) => b.id === messageId)?.reactions ?? m.reactions } : m)));
      }
      return result;
    },
    [service, apply],
  );

  const pin = useCallback(
    async (messageId: string, pinned: boolean) => {
      const result = await service.pin(messageId, pinned);
      if (result.ok) apply((cur) => cur.map((m) => (m.id === messageId ? { ...m, pinnedAt: pinned ? new Date().toISOString() : null } : m)));
      return result;
    },
    [service, apply],
  );

  /** A poll is not shown before the server has it: the sheet it is written in stays open until then. */
  const sendPoll = useCallback(
    async (clientId: string, poll: { question: string; options: string[]; multiple: boolean }) => {
      const result = await service.createPoll(conversationId, clientId, poll);
      if (result.ok) apply((cur) => mergeMessages(cur, [result.value]));
      return result;
    },
    [service, conversationId, apply],
  );

  /** sending / failed are local; for my confirmed messages the other members' pointers decide sent/delivered/read. */
  const statusOf = useCallback(
    (message: ChatMessage): DeliveryStatus => {
      if (message.status === 'sending' || message.status === 'failed' || message.seq === null) return message.status;
      const ids = Object.keys(receipts.deliveredUpTo);
      return confirmedStatus(message.seq, {
        readUpTo: ids.map((id) => receipts.readUpTo[id] ?? null),
        deliveredUpTo: ids.map((id) => receipts.deliveredUpTo[id] ?? null),
      });
    },
    [receipts],
  );

  const typers = useMemo(() => activeTypers(typing, Date.now()), [typing]);

  return {
    userId,
    messages, load, loadError, hasMore, loadingMore, connection, typers, errors,
    reload: loadFirstPage, catchUp, loadOlder, send, sendAll, sendPoll, retry, discard, edit, remove, react, pin, notifyTyping, statusOf, markRead,
  };
}
