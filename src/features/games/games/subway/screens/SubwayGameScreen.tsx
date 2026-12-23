import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { PictureRow } from '../../../kit/PictureSheet';
import { ShopEntry } from '../../../shop/ShopEntry';
import { Button, Icon, ListGroup, ListRow, NavBar, Segmented, Sheet, StatCell, Text } from '@/shared/components';

import { CoverHero } from '../../../components/Covers';
import { formatClock } from '../../../engine/sync';

import { formatRaceTime } from '../room';
import { gamesService } from '../../../services';
import { SubwayControls, NO_BUTTONS, type HeldButtons } from '../components/SubwayControls';
import { useKeyboardControls } from '../components/useKeyboardControls';
import { SubwayGame, sameFrame, type GameStatus, type SubwayFrame, type SubwayGameHandle } from '../components/SubwayGame';
import type { RunResult } from '../engine/session';
import { CUE_LABEL, FAIL_HINT } from '../labels';
import { useSubwayBest, useSubwayStats } from '../store';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, zIndex: 5, left: 0, right: 0, paddingHorizontal: t.spacing.md, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  hud: { alignItems: 'center' as const, gap: 2, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.lg, borderTopWidth: 5, borderTopColor: t.colors.primary, backgroundColor: t.colors.overlay },
  hudLight: { color: t.colors.onAccent },
  time: { color: t.colors.onAccent, fontSize: 30, lineHeight: 34, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  cueWrap: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  cue: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay },
  cueText: { color: t.colors.warning, fontSize: 24, lineHeight: 28, ...displayText(t), letterSpacing: 1 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  cardBody: { padding: t.spacing.xl, gap: t.spacing.md },
  gap: { gap: t.spacing.sm },
  rule: { flexDirection: 'row' as const, gap: t.spacing.sm },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: t.colors.primary },
  resultTitle: { fontSize: 28, lineHeight: 32, ...displayText(t), letterSpacing: 1 },
  badge: { alignSelf: 'flex-start' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.pill, backgroundColor: t.colors.primarySoft },
  replayBar: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.lg, gap: t.spacing.sm, alignItems: 'center' as const },
  replayRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, justifyContent: 'center' as const },
  center: { alignItems: 'center' as const, gap: t.spacing.md },
  homeTop: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  page: { paddingHorizontal: t.layout.screenPadding, gap: 12, paddingBottom: 20 },
  stats: { flexDirection: 'row' as const, gap: 8 },
  startBar: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: t.layout.screenPadding, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.colors.border },
});

type HomeMode = 'run' | 'watch' | 'knot';

/** The server's answer for a finished solo run (only full runs that beat the ghost are sent, and only when signed in). */
type Verify = { state: 'idle' } | { state: 'sending' } | { state: 'recorded'; timeMs: number; today: number | null } | { state: 'failed'; message: string };

const INITIAL: SubwayFrame = { mode: 'home', lap: 1, time: 0, kmh: 0, cue: null, training: false, canTakeOver: false, waiting: false, fromStart: false };

/**
 * The Subway Game: a one-hoverboard, two-lap time trial (ported from the MIT-licensed "Subway Game" by avenoxai, `docs/SUBWAY-GAME.md`).
 * Full screen; it closes with its X only (a sideways swipe would steer). The game runs on the phone without an account; when the
 * player is signed in, a full run that beat the ghost is sent as an input tape to the server, which replays it and puts the time
 * it finds on the leaderboards (docs/SUBWAY-GAME.md).
 */
export function SubwayGameScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useNoSwipeBack();

  const game = useRef<SubwayGameHandle>(null);
  const held = useRef<HeldButtons>({ ...NO_BUTTONS });
  const [status, setStatus] = useState<GameStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [frame, setFrame] = useState<SubwayFrame>(INITIAL);
  const [result, setResult] = useState<RunResult | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [paused, setPausedState] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const { best, record } = useSubwayBest();
  const { stats, record: recordStats } = useSubwayStats();
  const [homeMode, setHomeMode] = useState<HomeMode>('run');
  const me = useCurrentUserId();
  const [verify, setVerify] = useState<Verify>({ state: 'idle' });

  const setPaused = useCallback((p: boolean) => {
    setPausedState(p);
    game.current?.setPaused(p);
    if (p) held.current = Object.assign(held.current, NO_BUTTONS);
  }, []);

  // Leaving the app freezes a run (the pause card shows when it comes back): the game never runs time that was missed.
  const modeRef = useRef(frame.mode);
  modeRef.current = frame.mode;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && (modeRef.current === 'play' || modeRef.current === 'replay')) setPaused(true);
    });
    return () => sub.remove();
  }, [setPaused]);

  // A button held when the mode changes (a crash, the result card) must not stay held for the next run.
  useEffect(() => {
    Object.assign(held.current, NO_BUTTONS);
  }, [frame.mode]);

  const onFrame = useCallback((next: SubwayFrame) => setFrame((prev) => (sameFrame(prev, next) ? prev : next)), []);
  const onStatus = useCallback((s: GameStatus, e: string | null) => {
    setStatus(s);
    setError(e);
  }, []);
  const onResult = useCallback(
    (r: RunResult) => {
      setResult(r);
      setNewBest(record(r));
      recordStats(r);
      const tape = r.won && !r.practice ? game.current?.fullRunTape() : null;
      if (!tape || !me || gamesService.source === 'unavailable') {
        setVerify({ state: 'idle' });
        return;
      }
      setVerify({ state: 'sending' });
      void gamesService.submitSubway({ mode: 'solo', roomId: null, tape }).then((answer) => {
        if (answer.ok) setVerify({ state: 'recorded', timeMs: answer.value.timeMs, today: answer.value.best?.day ?? null });
        else setVerify({ state: 'failed', message: answer.error.message });
      });
    },
    [record, recordStats, me],
  );

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.dismissTo(ROUTES.games);
  };
  const run = (action: () => void) => () => {
    setResult(null);
    setNewBest(false);
    setVerify({ state: 'idle' });
    setShowHow(false);
    setPaused(false);
    action();
  };
  const seconds = (value: number) => formatNumber(value, { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  const playing = frame.mode === 'play';
  const jump = useCallback(() => game.current?.jump(), []);
  const flip = useCallback(() => game.current?.flip(), []);
  useKeyboardControls(held, jump, flip, playing && !paused);
  const home = frame.mode === 'home' && status === 'ready';

  return (
    <GestureHandlerRootView style={styles.root}>
      <SubwayGame ref={game} held={held} onFrame={onFrame} onResult={onResult} onStatus={onStatus} attempt={attempt} />

      {home ? null : (
      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel={t('games.solo.subway.close')}>
          <Icon name="close" size={22} color={colors.onAccent} />
        </Pressable>
        {playing ? (
          <View style={styles.hud} pointerEvents="none">
            <Text variant="caption" style={styles.hudLight}>{frame.training ? t('games.solo.subway.hud.practiceLap', { lap: frame.lap }) : t('games.solo.subway.hud.lap', { lap: frame.lap })}</Text>
            <Text style={styles.time}>{seconds(frame.time)}</Text>
            <Text variant="caption" style={styles.hudLight}>{t('games.solo.subway.hud.speed', { speed: formatNumber(frame.kmh) })}</Text>
          </View>
        ) : (
          <View />
        )}
        {playing ? (
          <Pressable style={styles.round} onPress={() => setPaused(true)} accessibilityRole="button" accessibilityLabel={t('games.solo.subway.pause.button')}>
            <Icon name="pause" size={20} color={colors.onAccent} />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>
      )}

      {playing && frame.waiting && !paused ? (
        <View style={[styles.cueWrap, { top: insets.top + 150 }]} pointerEvents="none">
          <View style={styles.cue}>
            <Text style={styles.cueText}>{frame.fromStart ? t('games.solo.subway.ready.holdRight') : t('games.solo.subway.ready.touch')}</Text>
          </View>
        </View>
      ) : null}

      {playing && frame.cue && !frame.waiting ? (
        <View style={[styles.cueWrap, { top: insets.top + 150 }]} pointerEvents="none">
          <View style={styles.cue}>
            <Text style={styles.cueText}>{CUE_LABEL[frame.cue]}</Text>
          </View>
        </View>
      ) : null}

      {playing && !paused ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
          <SubwayControls held={held} onJump={jump} onFlip={flip} />
        </View>
      ) : null}

      {frame.mode === 'replay' ? (
        <View style={[styles.replayBar, { paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
          <View style={styles.hud} pointerEvents="none">
            <Text variant="bodyStrong" style={styles.hudLight}>{t('games.solo.subway.replay.watching')}</Text>
            <Text style={styles.time}>{seconds(frame.time)}</Text>
          </View>
          <View style={styles.replayRow}>
            {frame.canTakeOver ? <Button label={t('games.solo.subway.replay.takeOver')} icon="game-controller-outline" onPress={run(() => game.current?.takeOver())} /> : null}
            <Button label={t('games.solo.subway.replay.stop')} variant="secondary" onPress={run(() => game.current?.menu())} />
          </View>
        </View>
      ) : null}

      {status === 'loading' ? (
        <View style={styles.scrim}>
          <View style={styles.center}>
            <Icon name="train-outline" size={40} color={colors.onAccent} />
            <Text variant="bodyStrong" style={styles.hudLight}>{t('games.solo.subway.loading')}</Text>
          </View>
        </View>
      ) : null}

      {status === 'error' ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text variant="subheading">{t('games.solo.subway.errorTitle')}</Text>
              <Text variant="body" tone="secondary">{t('games.solo.subway.errorMessage')}</Text>
              {error ? <Text variant="caption" tone="muted" numberOfLines={3}>{error}</Text> : null}
              <Button label={t('games.solo.subway.retry')} onPress={() => { setStatus('loading'); setAttempt((a) => a + 1); }} fullWidth />
            </View>
          </View>
        </View>
      ) : null}

      {home ? (
        <View style={[StyleSheet.absoluteFill, styles.root]}>
          <View style={[styles.homeTop, { paddingTop: insets.top }]}>
            <NavBar onBack={close} />
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.page}>
            <CoverHero gameId="subway" title={t('games.home.tileSubway')} subtitle={t('games.solo.subway.home.lead')} />
            <View style={styles.stats}>
              <StatCell value={best === null ? '–' : formatClock(best).padStart(5, '0')} label={t('games.solo.subway.home.statBest')} />
              <StatCell value={formatNumber(stats.runs)} label={t('games.solo.subway.home.statRuns')} />
              <StatCell value={formatNumber(stats.wins)} label={t('games.solo.subway.home.statWins')} />
            </View>
            <Segmented<HomeMode>
              accessibilityLabel={t('games.solo.subway.home.mode')}
              value={homeMode}
              onChange={setHomeMode}
              options={[
                { value: 'run', label: t('games.solo.subway.home.modeRun') },
                { value: 'watch', label: t('games.solo.subway.home.modeWatch') },
                { value: 'knot', label: t('games.solo.subway.home.modeKnot') },
              ]}
            />
            <ListGroup>
              <ShopEntry gameId="subway" bare />
              <ListRow icon="chevron-right" title={t('games.solo.subway.home.controls')} subtitle={t('games.solo.subway.home.controlsShort')} onPress={() => setShowHow(true)} />
              <PictureRow gameId="subway" />
              <ListRow icon="people" title={t('games.subway.solo.race')} onPress={() => router.push(ROUTES.gameNew('subway'))} />
            </ListGroup>
            {homeMode === 'run' ? null : <Text variant="caption" tone="muted">{homeMode === 'watch' ? t('games.solo.subway.home.modeWatchHint') : t('games.solo.subway.home.modeKnotHint')}</Text>}
          </ScrollView>

          <View style={[styles.startBar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            <Button label={t('games.solo.subway.home.times')} icon="trophy" variant="secondary" flex onPress={() => router.push(ROUTES.subwayLeaderboard('solo'))} />
            <Button label={t('games.solo.subway.home.start')} icon="play" flex onPress={run(() => (homeMode === 'run' ? game.current?.start() : homeMode === 'watch' ? game.current?.watch() : game.current?.practiceKnot()))} />
          </View>

          <Sheet visible={showHow} title={t('games.solo.subway.menu.howTitle')} onClose={() => setShowHow(false)}>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.gap}>
              <Text variant="captionStrong" tone="secondary">{t('games.solo.subway.controls.steerHint')}</Text>
              {[t('games.solo.subway.rules.rule1'), t('games.solo.subway.rules.rule2'), t('games.solo.subway.rules.rule3'), t('games.solo.subway.rules.rule4')].map((rule) => (
                <View key={rule} style={styles.rule}>
                  <View style={styles.bullet} />
                  <Text variant="body" style={{ flex: 1 }}>{rule}</Text>
                </View>
              ))}
              <Text variant="caption" tone="muted">{t('games.solo.subway.home.modeRunHint')}</Text>
              <Text variant="caption" tone="muted">{t('games.solo.subway.status')}</Text>
              <Text variant="caption" tone="muted">{t('games.solo.subway.about')}</Text>
            </ScrollView>
          </Sheet>
        </View>
      ) : null}

      {paused && status === 'ready' && (frame.mode === 'play' || frame.mode === 'replay') ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text variant="subheading">{t('games.solo.subway.pause.title')}</Text>
              <Button label={t('games.solo.subway.pause.resume')} icon="play" onPress={() => setPaused(false)} fullWidth />
              <Button label={t('games.solo.subway.result.retry')} variant="secondary" onPress={run(() => game.current?.retry())} fullWidth />
              <Button label={t('games.solo.subway.result.menu')} variant="ghost" onPress={run(() => game.current?.menu())} fullWidth />
            </View>
          </View>
        </View>
      ) : null}

      {frame.mode === 'result' && result ? (
        <View style={[styles.scrim, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text variant="captionStrong" tone="secondary">{result.practice ? t('games.solo.subway.result.tagPractice', { time: seconds(result.time) }) : t('games.solo.subway.result.tagRun', { time: seconds(result.time) })}</Text>
              <Text style={[styles.resultTitle, { color: result.won ? colors.success : colors.danger }]}>{result.won ? t('games.solo.subway.result.won') : result.reason ? t('games.solo.subway.result.fell') : t('games.solo.subway.result.late')}</Text>
              <Text variant="body" tone="secondary">
                {result.won ? t('games.solo.subway.result.tipWon', { margin: formatNumber(result.margin, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) : result.reason ? FAIL_HINT[result.reason] : t('games.solo.subway.result.tipLate')}
              </Text>
              {newBest ? (
                <View style={styles.badge}>
                  <Text variant="captionStrong" tone="accent">{t('games.solo.subway.result.newBest')}</Text>
                </View>
              ) : best !== null ? (
                <Text variant="caption" tone="muted">{t('games.solo.subway.result.best', { time: seconds(best) })}</Text>
              ) : null}
              {verify.state === 'sending' ? <Text variant="caption" tone="secondary">{t('games.subway.solo.sending')}</Text> : null}
              {verify.state === 'recorded' ? (
                <Text variant="captionStrong" tone="accent">
                  {verify.today !== null && verify.today < verify.timeMs
                    ? t('games.subway.solo.recordedToday', { time: formatRaceTime(verify.timeMs), best: formatRaceTime(verify.today) })
                    : t('games.subway.solo.recorded', { time: formatRaceTime(verify.timeMs) })}
                </Text>
              ) : null}
              {verify.state === 'failed' ? <Text variant="caption" tone="danger">{t('games.subway.solo.failed', { reason: verify.message })}</Text> : null}
              {result.won && !result.practice && !me ? <Text variant="caption" tone="muted">{t('games.subway.solo.signIn')}</Text> : null}
              <Button label={t('games.solo.subway.result.retry')} icon="refresh" onPress={run(() => game.current?.retry())} fullWidth />
              <Button label={t('games.solo.subway.result.previous')} variant="secondary" onPress={run(() => game.current?.previousSector())} fullWidth />
              {verify.state === 'recorded' ? <Button label={t('games.subway.board.open')} icon="trophy-outline" variant="secondary" onPress={() => router.push(ROUTES.subwayLeaderboard('solo'))} fullWidth /> : null}
              <Button label={t('games.solo.subway.result.menu')} variant="ghost" onPress={run(() => game.current?.menu())} fullWidth />
            </View>
          </View>
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}
