import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Icon, Segmented, Text, type IconName } from '@/shared/components';

import { formatRaceTime } from '../room';
import { gamesService } from '../../../services';
import { SubwayControls, NO_BUTTONS, type HeldButtons } from '../components/SubwayControls';
import { useKeyboardControls } from '../components/useKeyboardControls';
import { SubwayGame, sameFrame, type GameStatus, type SubwayFrame, type SubwayGameHandle } from '../components/SubwayGame';
import type { RunResult } from '../engine/session';
import { CUE_LABEL, FAIL_HINT } from '../labels';
import { winRate } from '../engine/stats';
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
  heroText: { height: 170, justifyContent: 'flex-end' as const, paddingHorizontal: 20, paddingBottom: 14, gap: 4 },
  page: { backgroundColor: t.colors.background, paddingHorizontal: 20, gap: 20 },
  stats: { flexDirection: 'row' as const, gap: 10 },
  stat: { flex: 1, gap: 4, padding: 12, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  tiles: { flexDirection: 'row' as const, gap: 10 },
  tile: { flex: 1, alignItems: 'center' as const, gap: 8, paddingVertical: 14, paddingHorizontal: 8, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primarySoft },
  startBar: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, flexDirection: 'row' as const, gap: 10, paddingHorizontal: 20, paddingTop: 14, backgroundColor: t.colors.surface, borderTopWidth: 1, borderTopColor: t.colors.border },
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
    else router.replace(ROUTES.games);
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
  useKeyboardControls(held, () => game.current?.jump(), () => game.current?.flip(), playing && !paused);
  const home = frame.mode === 'home' && status === 'ready';

  return (
    <GestureHandlerRootView style={styles.root}>
      <SubwayGame ref={game} held={held} onFrame={onFrame} onResult={onResult} onStatus={onStatus} attempt={attempt} />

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
          <SubwayControls held={held} onJump={() => game.current?.jump()} onFlip={() => game.current?.flip()} />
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
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 150 }}>
            <LinearGradient colors={[withAlpha(colors.background, 0), colors.background]} style={styles.heroText}>
              <Text variant="overline" style={{ color: colors.primaryInk }}>{t('games.solo.subway.home.overline')}</Text>
              <Text variant="display" accessibilityRole="header">{t('games.solo.subway.name')}</Text>
            </LinearGradient>
            <View style={[styles.page, { paddingBottom: insets.bottom + 110 }]}>
              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Text variant="overline">{t('games.solo.subway.home.statBest')}</Text>
                  <Text variant="heading" tone="accent" style={{ fontVariant: ['tabular-nums'] }}>{best === null ? '–' : seconds(best)}</Text>
                </View>
                <View style={styles.stat}>
                  <Text variant="overline">{t('games.solo.subway.home.statRuns')}</Text>
                  <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{formatNumber(stats.runs)}</Text>
                </View>
                <View style={styles.stat}>
                  <Text variant="overline">{t('games.solo.subway.home.statWins')}</Text>
                  <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{winRate(stats) === null ? '–' : formatNumber(winRate(stats) ?? 0, { style: 'percent', maximumFractionDigits: 0 })}</Text>
                </View>
              </View>

              <View style={styles.gap}>
                <Text variant="subheading">{t('games.solo.subway.home.mode')}</Text>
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
                <Text variant="caption" tone="muted">{homeMode === 'run' ? t('games.solo.subway.home.modeRunHint') : homeMode === 'watch' ? t('games.solo.subway.home.modeWatchHint') : t('games.solo.subway.home.modeKnotHint')}</Text>
              </View>

              <View style={styles.gap}>
                <Text variant="subheading">{t('games.solo.subway.home.controls')}</Text>
                <View style={styles.tiles}>
                  {([['chevron-right', 'games.solo.subway.home.tileSteer'], ['arrow-up', 'games.solo.subway.home.tileJump'], ['refresh', 'games.solo.subway.home.tileFlip']] as const).map(([icon, key]) => (
                    <View key={key} style={styles.tile}>
                      <View style={styles.tileIcon}>
                        <Icon name={icon as IconName} size={20} color={colors.primary} />
                      </View>
                      <Text variant="caption" style={{ textAlign: 'center', fontWeight: '600' }}>{t(key)}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <Button label={t('games.subway.solo.race')} icon="people-outline" variant="secondary" onPress={() => router.push(ROUTES.gameNew('subway'))} fullWidth />
              <Button label={showHow ? t('games.solo.subway.close') : t('games.solo.subway.menu.howTitle')} icon="help-circle-outline" variant="ghost" onPress={() => setShowHow((v) => !v)} fullWidth />
              {showHow ? (
                <View style={styles.gap}>
                  <Text variant="captionStrong" tone="secondary">{t('games.solo.subway.controls.steerHint')}</Text>
                  {[t('games.solo.subway.rules.rule1'), t('games.solo.subway.rules.rule2'), t('games.solo.subway.rules.rule3'), t('games.solo.subway.rules.rule4')].map((rule) => (
                    <View key={rule} style={styles.rule}>
                      <View style={styles.bullet} />
                      <Text variant="body" style={{ flex: 1 }}>{rule}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <Text variant="caption" tone="muted">{t('games.solo.subway.status')}</Text>
              <Text variant="caption" tone="muted">{t('games.solo.subway.about')}</Text>
            </View>
          </ScrollView>

          <View style={[styles.startBar, { paddingBottom: insets.bottom + 12 }]}>
            <Button label={t('games.solo.subway.home.times')} variant="secondary" onPress={() => router.push(ROUTES.subwayLeaderboard('solo'))} />
            <View style={{ flex: 1 }}>
              <Button
                label={t('games.solo.subway.home.start')}
                icon="play"
                fullWidth
                onPress={run(() => (homeMode === 'run' ? game.current?.start() : homeMode === 'watch' ? game.current?.watch() : game.current?.practiceKnot()))}
              />
            </View>
          </View>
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
