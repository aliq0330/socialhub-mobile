import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, getActiveLanguage, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { SHARE_CARD_WIDTH, type ChatAttachedCardProps } from '@/features/chat/public';
import { Button, Icon, Lettering, Text, type IconName } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { gameTone } from '../../components/Covers';
import { TRIVIA_CATEGORY_LABEL, gameName, personName } from '../../labels';
import { moodOf, outcomeOf, timeLeft, type CardMood, type ChatCard } from '../engine/wire';
import { useCardAction, useChatCard, useStartChatGame } from '../hooks/useChatGames';
import { gameWords, openChatGame } from '../open';
import { CardCover } from './CardCover';
import { Duel, Ranking } from './Seats';

const createStyles = (t: Theme) => ({
  card: { width: SHARE_CARD_WIDTH, borderRadius: 24, overflow: 'hidden' as const, backgroundColor: t.colors.surface, borderBottomWidth: 3, borderBottomColor: t.colors.border },
  body: { padding: 12, gap: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  tag: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: t.colors.surfaceSecondary },
  verdict: { position: 'absolute' as const, left: 8, right: 8, bottom: 2 },
});

const TAG_ICON: Partial<Record<CardMood, IconName>> = { myTurn: 'clock', join: 'bolt' };

/** A game of the chat as a card: who has played, whose turn it is, how it ended, and the one thing to do now. */
export function ChatGameCard({ messageId, version, gameId, words }: ChatAttachedCardProps) {
  const styles = useStyles(createStyles);
  const q = useChatCard(messageId, version);
  if (!q.data) {
    // Not known yet, or not to be read any more: the same frame with the words of the message, so nothing jumps.
    return (
      <View style={styles.card}>
        {gameId ? <CardCover gameId={gameId} height={112} /> : null}
        <View style={styles.body}><Text variant="bodyStrong">{gameId ? gameName(gameId) : words}</Text></View>
      </View>
    );
  }
  return <Known card={q.data} />;
}

function Known({ card }: { card: ChatCard }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const me = useCurrentUserId();
  const here = useIsFocused();
  const join = useCardAction('join');
  const nudge = useCardAction('nudge');
  const again = useStartChatGame(card.conversationId);
  const [error, setError] = useState<string | null>(null);
  const fail = { onError: (e: Error) => setError(e.message) };
  const name = gameName(card.gameId);
  const mood = moodOf(card);
  const outcome = outcomeOf(card, me);
  const solo = card.kind === 'solo';
  const others = card.seats.filter((s) => s.id !== me);
  const played = card.seats.filter((s) => s.status === 'done').length;
  const host = card.seats[0];
  const toRoom = (roomId: string) => router.push(ROUTES.gameRoom(roomId));

  // A live game has just found its second player while I look at the chat: we go in together.
  const before = useRef(card.status);
  useEffect(() => {
    const was = before.current;
    before.current = card.status;
    if (was === 'open' && card.status === 'playing' && card.kind === 'live' && card.roomId && here) router.push(ROUTES.gameRoom(card.roomId));
  }, [card.status, card.kind, card.roomId, here]);

  // A live match has its own clock.
  const left = card.status === 'open' || (card.status === 'playing' && card.kind !== 'live') ? timeLeft(card.deadline, Date.now()) : null;
  const tag = mood === 'myTurn' ? t(solo && card.group && !card.seated ? 'games.inChat.tag.open' : 'games.inChat.tag.mine')
    : mood === 'void' ? t('games.inChat.tag.void') : mood === 'over' ? t('games.inChat.tag.over')
    : card.kind === 'live' ? t('games.inChat.tag.live') : solo && card.group ? t('games.inChat.tag.played', { count: played, all: card.seats.length })
    : mood === 'waiting' && card.seated ? t('games.inChat.tag.theirs') : t('games.inChat.oneOnOne');
  const verdict = outcome === 'win' ? t('games.inChat.won') : outcome === 'loss' ? (card.group && card.winners.length === 1 ? t('games.inChat.wonBy', { name: personName(card.seats.find((s) => s.id === card.winners[0])?.person) }) : t('games.inChat.lost')) : outcome === 'draw' ? t('games.inChat.draw') : null;

  const run = (then: () => void) => () => { tapFeedback(); setError(null); then(); };
  const rematch = run(() => again.mutate({ gameId: card.gameId, words: gameWords(name), topic: card.topic }, { ...fail, onSuccess: (id) => { if (solo || (card.kind === 'turn' && !card.group)) openChatGame(id); } }));
  const take = run(() => join.mutate(card.messageId, { ...fail, // Into a live match both go the same way: the card sees that it has begun.
    onSuccess: (c) => { if (c.kind === 'turn' && c.canPlay) openChatGame(c.messageId); } }));
  const watched = others.find((s) => s.status === 'done');

  let actions = null;
  if (mood === 'myTurn') actions = <Button compact flex label={t('games.inChat.play')} icon="play" onPress={run(() => openChatGame(card.messageId))} />;
  else if (mood === 'join') actions = <Button compact flex label={t(card.kind === 'live' ? 'games.inChat.playNow' : 'games.inChat.take')} icon={card.kind === 'live' ? 'bolt' : 'check'} loading={join.isPending} onPress={take} />;
  else if (card.roomId && card.seated) actions = <Button compact flex variant={mood === 'invite' ? 'secondary' : 'primary'} label={t(mood === 'invite' ? 'games.inChat.waitAtTable' : 'games.inChat.toMatch')} onPress={run(() => toRoom(card.roomId!))} />;
  else if (mood === 'over' && card.seated) {
    actions = (
      <>
        {solo && !card.group && watched && card.canWatch ? <Button compact flex variant="secondary" label={t('games.inChat.watchShort')} icon="play" onPress={run(() => openChatGame(card.messageId, watched.id))} /> : null}
        <Button compact flex label={t('games.inChat.again')} icon={solo && !card.group && watched && card.canWatch ? undefined : 'refresh'} loading={again.isPending} onPress={rematch} />
      </>
    );
  } else if (mood === 'waiting' && card.seated) {
    actions = (
      <>
        {card.kind === 'turn' ? <Button compact flex variant="secondary" label={t('games.inChat.look')} icon="eye" onPress={run(() => openChatGame(card.messageId))} /> : null}
        {card.canNudge ? <Button compact flex variant="secondary" label={t('games.inChat.nudge')} icon="hand" loading={nudge.isPending} onPress={run(() => nudge.mutate(card.messageId, fail))} /> : null}
      </>
    );
  }

  const free = card.maxSeats - card.seats.length;
  const topic = card.topic && card.topic !== 'mixed' ? TRIVIA_CATEGORY_LABEL[card.topic as keyof typeof TRIVIA_CATEGORY_LABEL] ?? null : null;
  const line = card.status === 'void' ? t('games.inChat.voided')
    : mood === 'join' ? t(card.kind === 'live' ? 'games.inChat.waitsForYou' : 'games.inChat.seeks', { name: personName(host?.person) })
    : mood === 'invite' ? t(card.group ? 'games.inChat.seekMine' : 'games.inChat.waitsLive')
    : solo && card.group && card.status === 'playing' && free > 0 ? t('games.inChat.free', { count: free })
    : null;
  const time = left ? t(left.unit === 'hours' ? 'games.inChat.leftHours' : 'games.inChat.leftMinutes', { count: left.count }) : null;
  const record = card.record && card.record.me + card.record.other > 1 ? t('games.inChat.between', { me: formatNumber(card.record.me), other: formatNumber(card.record.other) }) : null;
  const small = [topic, line, time ?? record].filter(Boolean).join(' · ');

  return (
    <View style={styles.card}>
      <CardCover gameId={card.gameId} height={card.group && solo ? 92 : 112}>
        {verdict ? <View style={styles.verdict}><Lettering size={27} color={outcome === 'win' ? colors.primary : colors.onAccent} edge={gameTone(card.gameId, colors).edge}>{verdict}</Lettering></View> : null}
      </CardCover>
      <View style={styles.body}>
        <View style={styles.row}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name}</Text>
          <View style={styles.tag}>
            {TAG_ICON[mood] ? <Icon name={TAG_ICON[mood]!} size={12} color={colors.primaryInk} /> : null}
            <Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 15 }}>{tag}</Text>
          </View>
        </View>
        {solo && card.group ? <Ranking card={card} me={me} onWatch={(id) => openChatGame(card.messageId, id)} /> : card.seats.length > 1 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={card.kind !== 'turn' || !card.seated} onPress={() => openChatGame(card.messageId)}><Duel card={card} me={me} /></Pressable>
        ) : null}
        {card.hint ? (
          <View style={[styles.row, { justifyContent: 'center' }]} accessible accessibilityLabel={t('games.inChat.chain', { word: card.hint.word, letter: card.hint.letter })}>
            <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{card.hint.word}</Text>
            <Icon name="arrow-forward" size={14} color={colors.textSecondary} />
            <Lettering size={24} color={colors.primaryInk} edge={colors.surfaceSecondary}>{card.hint.letter.toLocaleUpperCase(getActiveLanguage())}</Lettering>
          </View>
        ) : null}
        {small ? <Text variant="caption" tone="secondary" style={{ fontSize: 12, lineHeight: 16 }}>{small}</Text> : null}
        {error ? <Text variant="caption" tone="danger">{error}</Text> : null}
        {actions ? <View style={styles.row}>{actions}</View> : null}
      </View>
    </View>
  );
}
