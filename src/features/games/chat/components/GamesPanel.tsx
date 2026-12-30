import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import type { ChatPanelProps } from '@/features/chat/public';
import { Avatar, Chip, Icon, IconButton, Notice, Text, type IconName } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { useOffered } from '../../hooks/offered';
import { TRIVIA_CATEGORY_LABEL, gameName, personName } from '../../labels';
import { CHAT_GAMES, type ChatGameDef } from '../engine/kinds';
import { useChatBoard, useStartChatGame } from '../hooks/useChatGames';
import { gameWords, openChatGame } from '../open';
import { GameThumb } from '../../components/Covers';
import { GameTile } from './GameTile';

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, marginBottom: 6 },
  surprise: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: t.colors.surfaceSecondary },
  section: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, marginTop: 10, marginBottom: 8, paddingHorizontal: 2 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, margin: -4 },
  third: { width: '33.33%' as const, padding: 4 },
  half: { width: '50%' as const, padding: 4 },
  strip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 52, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 18, backgroundColor: t.colors.surfaceSecondary, marginBottom: 6 },
});

const SHELVES = ['solo', 'turn', 'live'] as const;
const SHELF_ICON = { solo: 'bolt', turn: 'clock', live: 'people' } as const;
const TOPICS = Object.keys(TRIVIA_CATEGORY_LABEL) as (keyof typeof TRIVIA_CATEGORY_LABEL)[];

/** The games of a chat, in the place of the keyboard: what waits for me, who leads, and the games on three shelves (docs/CHAT-GAMES.md). */
export function GamesPanel({ conversationId, group, people, onSent, onClose }: ChatPanelProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const me = useCurrentUserId();
  const board = useChatBoard(conversationId);
  const start = useStartChatGame(conversationId);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<ChatGameDef | null>(null);
  const known = board.data?.games;
  const games = useOffered(CHAT_GAMES).filter((g) => !known || known.includes(g.id));
  const other = people[0];
  const otherName = other ? (other.displayName ?? other.username) : '';

  const play = (game: ChatGameDef, topic: string | null = null) => {
    tapFeedback();
    setError(null);
    start.mutate({ gameId: game.id, words: gameWords(gameName(game.id)), topic }, {
      onSuccess: (messageId) => {
        onSent();
        onClose();
        // My round, or my first move, comes at once. A live game and an open duel of a group wait for somebody in the chat.
        if (game.kind === 'solo' || (game.kind === 'turn' && !group)) openChatGame(messageId);
      },
      onError: (e) => setError(e.message),
    });
  };
  const surprise = () => play(games[Math.floor(Math.random() * games.length)]!);
  const section = (icon: IconName, title: string, hint: string) => (
    <View style={styles.section}>
      <Icon name={icon} size={16} color={colors.primaryInk} />
      <Text variant="bodyStrong" style={{ fontSize: 13, lineHeight: 18 }}>{title}</Text>
      <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1, fontSize: 11 }}>{hint}</Text>
    </View>
  );
  const tile = (g: ChatGameDef, wide: boolean) => (
    <View key={g.id} style={wide ? styles.half : styles.third}>
      <GameTile
        gameId={g.id} wide={wide} busy={start.isPending && start.variables?.gameId === g.id} disabled={start.isPending} onPress={() => (g.picks?.includes('category') ? setAsking(g) : play(g))}
        tag={!group || wide ? undefined : g.maxSeats > 2 ? t('games.inChat.upTo', { count: g.maxSeats }) : t('games.inChat.oneOnOne')}
      />
    </View>
  );
  if (asking) return (
    <View>
      <View style={styles.head}>
        <IconButton icon="chevron-back" label={t('common.shared.back')} onPress={() => setAsking(null)} />
        <GameThumb gameId={asking.id} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="heading" numberOfLines={1} style={{ fontSize: 18, lineHeight: 24 }}>{gameName(asking.id)}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{t('games.inChat.pickTopic')}</Text>
        </View>
      </View>
      {error ? <View style={{ marginBottom: 8 }}><Notice tone="error" message={error} /></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
        {TOPICS.map((c) => <Chip key={c} label={TRIVIA_CATEGORY_LABEL[c]} selected={c === 'mixed'} onPress={start.isPending ? undefined : () => play(asking, c)} />)}
      </View>
    </View>
  );
  const record = board.data?.record;
  const first = board.data?.week[0];
  const waiting = board.data?.waiting ?? [];
  return (
    <View>
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="heading" numberOfLines={1} style={{ fontSize: 18, lineHeight: 24 }}>{group || !otherName ? t('games.inChat.withGroup') : t('games.inChat.with', { name: otherName })}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {record && record.me + record.other > 0 ? t('games.inChat.record', { me: formatNumber(record.me), other: formatNumber(record.other), name: otherName }) : t('games.inChat.pick')}
          </Text>
        </View>
        {games.length > 1 ? (
          <Pressable accessibilityRole="button" disabled={start.isPending} onPress={surprise} style={({ pressed }) => [styles.surprise, { opacity: pressed || start.isPending ? 0.7 : 1 }]}>
            <Icon name="dice" size={18} color={colors.primaryInk} />
            <Text variant="captionStrong">{t('games.inChat.surprise')}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <View style={{ marginBottom: 8 }}><Notice tone="error" message={error} /></View> : null}
      {first ? (
        <View style={styles.strip}>
          <Image source={ART.crown} accessibilityIgnoresInvertColors style={{ width: 34, height: 34 }} />
          <Avatar name={personName(first.person)} userId={first.person.id} uri={first.person.avatarUrl} size={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="caption" tone="secondary">{t('games.inChat.champion')}</Text>
            <Text variant="bodyStrong" numberOfLines={1}>{first.person.id === me ? t('games.results.you') : personName(first.person)}</Text>
          </View>
          <Text variant="captionStrong">{t('games.inChat.wins', { count: first.wins })}</Text>
        </View>
      ) : null}
      {waiting.length > 0 ? (
        <>
          {section('bell', t('games.inChat.yourTurn'), t('games.inChat.yourTurnHint'))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {waiting.map((w) => (
              <Pressable key={w.messageId} accessibilityRole="button" accessibilityLabel={`${gameName(w.gameId)}, ${t('games.inChat.play')}`} onPress={() => { onClose(); openChatGame(w.messageId); }} style={({ pressed }) => [styles.strip, { marginBottom: 0, paddingRight: 14, opacity: pressed ? 0.75 : 1 }]}>
                <GameThumb gameId={w.gameId} size={38} />
                <Text variant="captionStrong">{gameName(w.gameId)}</Text>
                <Icon name="play" size={14} color={colors.primaryInk} />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {SHELVES.map((kind) => {
        const shelf = games.filter((g) => g.kind === kind);
        if (shelf.length === 0) return null;
        return (
          <View key={kind}>
            {section(SHELF_ICON[kind], t(`games.inChat.shelf.${kind}`), t(`games.inChat.shelfHint.${kind}`))}
            <View style={styles.grid}>{shelf.map((g) => tile(g, kind === 'live'))}</View>
          </View>
        );
      })}
      {known && games.length === 0 ? <Text variant="body" tone="secondary" style={{ textAlign: 'center', paddingVertical: 24 }}>{t('games.inChat.none')}</Text> : null}
    </View>
  );
}
