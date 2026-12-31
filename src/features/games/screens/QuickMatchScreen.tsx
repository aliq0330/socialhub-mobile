import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ART } from '@/core/art';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type CardTone, type Theme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Avatar, Button, GlassBackdrop, IconButton, Lettering, Notice, Rays, Text } from '@/shared/components';

import { StakeTag } from '../chips/StakeBanner';
import { GAME_MANIFESTS, quickField } from '../engine/catalog';
import { FEW_SECONDS } from '../engine/matchmaking';
import { formatClock } from '../engine/sync';
import { useMatchWait } from '../hooks/gameQueries';
import { useQuickMatch } from '../hooks/useQuickMatch';
import { gameName, settingValueLabel } from '../labels';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  sides: { flex: 1, flexDirection: 'row' as const, overflow: 'hidden' as const },
  side: { flex: 1, overflow: 'hidden' as const, alignItems: 'center' as const },
  seam: { width: 5, backgroundColor: t.colors.background },
  back: { position: 'absolute' as const, left: 16 },
  ring: { width: 148, height: 148, borderRadius: 74, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 12, borderWidth: 7, borderColor: t.colors.medals[0].bottom, backgroundColor: t.colors.quickMatch.bottom },
  foot: { paddingHorizontal: t.layout.screenPadding, paddingTop: 18, gap: 12 },
});

/** The moment between "found" and the room: long enough to read it, short enough not to wait. */
const FOUND_MS = 700;

/** A match without other people exists for every game but those whose questions stay on the server. */
const canPractise = (gameId: string): boolean => GAME_MANIFESTS.some((m) => m.id === gameId && (m.referee || m.autoStart) && !m.onlineOnly);

/** One half of the screen: colours, rays, a name and a figure that stands on the lower edge. */
function Side({ tone, name, line, art, hidden, avatar }: { tone: CardTone; name: string; line?: string; art: ImageSourcePropType; /** Only the outline: nobody is there yet. */ hidden?: boolean; avatar?: { url: string | null; userId: string } }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // The figure is as large as the room under the name allows.
  const [size, setSize] = useState(0);
  return (
    <LinearGradient onLayout={(e) => setSize(Math.max(160, Math.min(460, (e.nativeEvent.layout.height - insets.top - 140) / 0.82)))} colors={[tone.top, tone.bottom]} style={styles.side}>
      <Rays color={colors.onAccent} opacity={0.14} />
      <View style={{ marginTop: insets.top + 58, alignSelf: 'stretch', alignItems: 'center', paddingHorizontal: 8, gap: 4 }}>
        {avatar ? <Avatar name={name} uri={avatar.url} userId={avatar.userId} size={44} ring /> : <View style={{ height: 44, justifyContent: 'center' }}><Text variant="display" style={{ color: colors.onAccent }}>?</Text></View>}
        <Text variant="heading" numberOfLines={1} style={{ color: colors.onAccent, fontWeight: '800' }}>{name}</Text>
        {line ? <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onAccent }}>{line}</Text> : null}
      </View>
      <Image source={art} accessibilityIgnoresInvertColors style={{ position: 'absolute', bottom: -size * 0.18, width: size, height: size, ...(hidden ? { tintColor: tone.edge, opacity: 0.55 } : null) }} />
    </LinearGradient>
  );
}

/** Quick match: the server pairs people of similar skill (tolerance grows with waiting time) and opens a room. */
export function QuickMatchScreen({ gameId, stake: wanted, choice }: { gameId: string; /** The value of the game's `quickBy` setting. */ choice?: string; /** The chip table, from the address; nothing = a friendly one. */ stake?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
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
  const leave = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.games));

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <GlassBackdrop />
      <View style={styles.sides}>
        <Side tone={colors.gameCards.headball!} name={me?.displayName || t('games.results.you')} line={t('games.results.you')} art={ART.king} avatar={me ? { url: me.avatarUrl, userId: me.id } : undefined} />
        <View style={styles.seam} />
        <Side tone={colors.gameCards.battleship!} name={t('games.match.rival')} art={ART.wizard} hidden={state.phase !== 'matched'} />
      </View>
      <View style={[styles.back, { top: insets.top + 6 }]}>
        <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={leave} />
      </View>

      <View style={{ height: 0, alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
        <Animated.View style={[styles.ring, ring]} accessibilityRole="timer">
          <Text variant="captionStrong" numberOfLines={2} adjustsFontSizeToFit style={{ color: colors.onAccent, textAlign: 'center' }}>{gameName(gameId)}</Text>
          <Lettering size={34} color={colors.onAccent} edge={colors.quickMatch.edge}>{state.phase === 'waiting' ? formatClock(waited) : state.phase === 'matched' ? '✓' : state.phase === 'joining' ? '…' : '!'}</Lettering>
        </Animated.View>
      </View>

      <View style={[styles.foot, { paddingTop: 88, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {stake > 0 ? <View style={{ alignSelf: 'center' }}><StakeTag gameId={gameId} stake={stake} /></View> : null}
          {kind && choice ? <Text variant="bodyStrong" tone="accent" style={{ textAlign: 'center' }}>{settingValueLabel(kind.key, choice, gameId)}</Text> : null}
          {status ? <Text variant="heading" style={{ textAlign: 'center' }}>{status}</Text> : null}
          {searching ? <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{asking ? t('games.match.askAlone') : honest || t('games.match.hint')}</Text> : null}
        </View>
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
    </View>
  );
}
