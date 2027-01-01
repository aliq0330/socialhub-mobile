import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { useT, type TFunction } from '@/core/i18n';
import { PadInLook, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { Text } from '@/shared/components';
import { ChatPanel } from '@/shared/venue/ChatPanel';
import { hudLayout } from '@/shared/venue/hudLayout';
import { useRoomWriter } from '@/shared/venue/RoomHud';

import type { RoomMessage, RoomTalk } from '../../engine/types';
import { gameKeys, useRoomTalk } from '../../hooks/gameQueries';
import { personName } from '../../labels';
import { newActionId } from '../../services';

import type { Desk } from './desk';
import { feedAt, type FeedPlaces } from './place';
import { useMatchChat } from './useMatchChat';

const createStyles = (t: Theme) => ({
  feed: { position: 'absolute' as const },
  strip: { alignSelf: 'flex-start' as const, maxWidth: '100%' as const, borderRadius: 6, paddingHorizontal: 6, backgroundColor: withAlpha(t.colors.background, 0.42) },
  line: { fontSize: 12.5, lineHeight: 17, color: t.colors.text, textShadowColor: withAlpha(t.colors.background, 0.95), textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  tag: { fontSize: 9.5, lineHeight: 17, letterSpacing: 0.4 },
});

/** A line stays this long; then the picture is free again. */
const LINE_MS = 6500;
/** Never more than two: the picture belongs to the game. */
const LINES = 2;

const CIRCLES = { team: 'games.talk.team', pack: 'games.talk.pack', out: 'games.talk.out', secret: 'games.talk.knows', watching: 'games.talk.watchers' } as const;
const circle = (t: TFunction, note: string | null): string | null => (note && note in CIRCLES ? t(CIRCLES[note as keyof typeof CIRCLES]) : null);

/** Who reads what I write, or why I cannot write (the server decides it: `game_room_talk`). */
function noticeOf(t: TFunction, talk: RoomTalk | undefined): string | undefined {
  if (!talk) return undefined;
  if (!talk.open) return t(talk.note === 'silent' ? 'games.talk.noSilent' : talk.note === 'describing' ? 'games.talk.noDescribing' : talk.note === 'watching' ? 'games.talk.noWatching' : 'games.talk.noOther');
  if (talk.note === 'team') return t('games.talk.readTeam');
  const who = circle(t, talk.note);
  return who ? t('games.talk.readSome', { who }) : t('games.talk.readAll');
}

/** The written chat of a running match: two lines on the picture that go by themselves, and the whole chat when one opens it. `roomId` is empty against the computer. */
export function MatchChat({ roomId, me, desk, place, version }: { roomId: string; me: string | null; desk: Desk; place?: FeedPlaces; version: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const open = useStore(desk.store, (s) => s.chat);
  const chat = useMatchChat(roomId, true, 20_000);
  const talk = useRoomTalk(roomId, open).data;
  const lines = chat.lines;

  // New lines since the match was opened; what was written before it is in the chat, not on the picture.
  const newest = useRef<number | null>(null);
  const [fresh, setFresh] = useState<RoomMessage[]>([]);
  useEffect(() => {
    if (!lines) return;
    const from = newest.current;
    newest.current = Math.max(from ?? 0, ...lines.map((m) => m.id));
    if (from === null) return;
    const add = lines.filter((m) => m.id > from);
    if (add.length === 0) return;
    setFresh((x) => [...x, ...add].slice(-LINES));
    if (add.some((m) => !m.mine) && !desk.store.getState().chat) desk.store.setState({ unread: true });
    const ids = new Set(add.map((m) => m.id));
    setTimeout(() => setFresh((x) => x.filter((m) => !ids.has(m.id))), LINE_MS);
  }, [lines, desk]);
  // The circle changes with the match (somebody is out, a turn begins).
  useEffect(() => { if (open) void client.invalidateQueries({ queryKey: gameKeys.talk(roomId) }); }, [open, version, client, roomId]);

  const writing = useRef<{ body: string; id: string } | null>(null);
  const say = async (body: string): Promise<string | null> => {
    if (writing.current?.body !== body) writing.current = { body, id: newActionId() };
    const no = await chat.say(body, writing.current.id);
    if (no) {
      if (no.code === 'chat_closed') void client.invalidateQueries({ queryKey: gameKeys.talk(roomId) });
      return no.message;
    }
    writing.current = null;
    return null;
  };
  const writer = useRoomWriter(say, { max: 300, muted: talk ? !talk.open : false });
  const [report, setReport] = useState<string | null>(null);
  const people = useMemo(() => (lines ?? []).map((m) => ({ userId: m.userId, displayName: m.mine ? t('games.results.you') : personName(m.user), avatarUrl: m.user?.avatarUrl ?? null })), [lines, t]);
  const close = () => { writer.stop(); desk.store.setState({ chat: false, unread: false }); };
  const corner = useStore(desk.store, (s) => s.corner);
  const at = box ? feedAt(box.w, box.h, insets, place, corner) : null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setBox((x) => (x?.w === w && x.h === h ? x : { w, h })); }}>
      {at && !open && fresh.length > 0 ? (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(400)} style={[styles.feed, at]} pointerEvents="box-none">
          <Pressable onPress={() => desk.store.setState({ chat: true, score: false, unread: false })} accessibilityRole="button" accessibilityLabel={t('games.talk.open')} accessibilityLiveRegion="polite" style={{ alignSelf: 'flex-start' }}>
            {fresh.map((m) => {
              const who = circle(t, m.note);
              return (
                <Text key={m.id} variant="caption" numberOfLines={1} style={[styles.line, styles.strip]}>
                  {who || talk?.judged ? <Text variant="captionStrong" style={[styles.line, styles.tag, { color: who ? colors.success : colors.warning }]}>{who ?? t('games.talk.all')}{'  '}</Text> : null}
                  <Text variant="captionStrong" style={[styles.line, { color: colors.primaryInk }]}>{m.mine ? t('games.results.you') : personName(m.user)}{'  '}</Text>
                  {m.body}
                </Text>
              );
            })}
          </Pressable>
        </Animated.View>
      ) : null}
      {box ? (
        <PadInLook>
          <ChatPanel
            inline visible={open} onClose={close} title={t('games.talk.title')} meId={me ?? ''} canModerate={false} writer={writer} notice={chat.local ? t('games.talk.onlyHere') : noticeOf(t, talk)}
            messages={(lines ?? []).map((m) => ({ id: String(m.id), userId: m.userId, body: m.body, createdAt: m.createdAt }))} players={people}
            layout={hudLayout(box.w, box.h, insets)} onDelete={() => {}} onPerson={chat.local ? undefined : (id) => { if (id !== me) desk.person((lines ?? []).find((m) => m.userId === id)?.user ?? id); }}
            onReport={(id) => { close(); setReport(id); }}
          />
        </PadInLook>
      ) : null}
      {report ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report} /> : null}
    </View>
  );
}
