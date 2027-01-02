import { Stack, router } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { GameLookProvider, ReadingSide, useStyles, useTheme, type Theme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Button, Icon, Notice, Screen, Text } from '@/shared/components';

import { StakeTag } from '../chips/StakeBanner';
import { RoomFaces } from '../components/RoomFaces';
import { GAME_MANIFESTS, quickField } from '../engine/catalog';
import { FEW_SECONDS } from '../engine/matchmaking';
import { formatClock } from '../engine/sync';
import type { Participant } from '../engine/types';
import { gameLook } from '../games/looks';
import { useMatchWait } from '../hooks/gameQueries';
import { useQuickMatch } from '../hooks/useQuickMatch';
import { gameName, settingValueLabel } from '../labels';

const createStyles = (t: Theme) => ({
  middle: { flex: 1, justifyContent: 'center' as const, gap: 22 },
  clock: { alignItems: 'center' as const },
  time: { fontSize: 46, lineHeight: 56, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] },
  foot: { gap: 10 },
});

/** The moment between "found" and the room: long enough to read it, short enough not to wait. */
const FOUND_MS = 700;

/** A match without other people exists for every game but those whose questions stay on the server. */
const canPractise = (gameId: string): boolean => GAME_MANIFESTS.some((m) => m.id === gameId && (m.referee || m.autoStart) && !m.onlineOnly);

/** Quick match in the colours of the game, as the room that follows it (RULES.md J.29). */
export function QuickMatchScreen(props: ComponentProps<typeof QuickMatch>) {
  return <GameLookProvider plain look={gameLook(props.gameId)}><ReadingSide><QuickMatch {...props} /></ReadingSide></GameLookProvider>;
}

/** The server pairs people of similar skill (tolerance grows with waiting time) and opens a room. */
function QuickMatch({ gameId, stake: wanted, choice }: { gameId: string; /** The value of the game's `quickBy` setting. */ choice?: string; /** The chip table, from the address; nothing = a friendly one. */ stake?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const me = useMyProfile().data;
  const stake = Math.max(0, Math.trunc(Number(wanted)) || 0);
  const { state, retry, cancel } = useQuickMatch(gameId, stake, choice);
  const kind = quickField(gameId);
  const [now, setNow] = useState(() => Date.now());
  const searching = state.phase === 'joining' || state.phase === 'waiting';

  useEffect(() => {
    if (state.phase !== 'waiting') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.phase]);

  useEffect(() => {
    if (state.phase !== 'matched') return;
    const id = setTimeout(() => router.replace(ROUTES.gameRoom(state.roomId)), FOUND_MS);
    return () => clearTimeout(id);
  }, [state]);

  const beat = useSharedValue(1);
  useEffect(() => {
    if (searching && !reduce) beat.value = withRepeat(withSequence(withTiming(1.07, { duration: 650 }), withTiming(1, { duration: 650 })), -1);
    else beat.value = withTiming(state.phase === 'matched' && !reduce ? 1.18 : 1, { duration: 200 });
    return () => cancelAnimation(beat);
  }, [searching, state.phase, reduce, beat]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  const waited = state.phase === 'waiting' ? Math.max(0, (now - new Date(state.entry.queuedAt).getTime()) / 1000) : 0;
  // two minutes without anybody: go on, or play the computer; asked again after as long again
  const usual = useMatchWait().data?.[gameId];
  const [asked, setAsked] = useState(0);
  const every = state.phase === 'waiting' ? state.entry.aloneSeconds : 0;
  const asking = state.phase === 'waiting' && canPractise(gameId) && waited >= every * (asked + 1);
  useEffect(() => { if (state.phase === 'joining') setAsked(0); }, [state.phase]);
  const minutes = Math.floor((usual ?? 0) / 60);
  const honest = [usual === undefined ? null : minutes < 1 ? t('games.match.usualShort') : t('games.match.usual', { from: minutes, to: minutes + 1 }), waited >= FEW_SECONDS ? t('games.match.few') : null].filter(Boolean).join(' ');
  const status = state.phase === 'joining' ? t('games.match.joining') : state.phase === 'waiting' ? t('games.match.searching') : state.phase === 'matched' ? t('games.match.found') : state.phase === 'stopped' ? t('games.match.stopped') : null;

  const manifest = GAME_MANIFESTS.find((m) => m.id === gameId);
  const places = Math.min(8, manifest?.maxPlayers ?? 2);
  const mine: Participant[] = me ? [{ user: me, userId: me.id, role: 'player', isReady: true, online: true, joinedAt: '' }] : [];

  return (
    <Screen scroll={false} safeTop back title={gameName(gameId)} subtitle={t('games.match.title')}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.middle}>
        <RoomFaces quiet people={mine} places={places} sides={null} hostId={null} me={me?.id ?? null} />
        <Animated.View style={[styles.clock, ring]} accessibilityRole="timer">
          {state.phase === 'matched' ? <Icon name="check" size={46} color={colors.primaryInk} /> : <Text variant="display" style={styles.time}>{state.phase === 'waiting' ? formatClock(waited) : state.phase === 'joining' ? '…' : '!'}</Text>}
        </Animated.View>
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {stake > 0 ? <View style={{ alignSelf: 'center' }}><StakeTag gameId={gameId} stake={stake} /></View> : null}
          {kind && choice ? <Text variant="bodyStrong" tone="accent" style={{ textAlign: 'center' }}>{settingValueLabel(kind.key, choice, gameId)}</Text> : null}
          {status ? <Text variant="heading" style={{ textAlign: 'center' }}>{status}</Text> : null}
          {searching ? <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{asking ? t('games.match.askAlone') : honest || t('games.match.hint')}</Text> : null}
        </View>
      </View>
      <View style={styles.foot}>
        {state.phase === 'error' ? <Notice tone="error" message={state.message} /> : null}
        {asking ? (
          <>
            <Button label={t('games.match.keepWaiting')} icon="hourglass-outline" onPress={() => setAsked(Math.floor(waited / every))} />
            <Button label={t('games.match.computer')} icon="hardware-chip-outline" variant="inverse" onPress={() => { void cancel(); router.replace(ROUTES.gameSolo(gameId)); }} />
          </>
        ) : null}
        {searching ? <Button label={t('games.match.cancel')} variant="secondary" onPress={() => void cancel()} /> : null}
        {state.phase === 'stopped' || state.phase === 'error' ? (
          <>
            <Button label={t('games.match.retry')} icon="refresh" onPress={() => void retry()} />
            <Button label={t('games.detail.shortCreate')} variant="secondary" onPress={() => router.replace(ROUTES.gameNew(gameId, undefined, stake, choice))} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
