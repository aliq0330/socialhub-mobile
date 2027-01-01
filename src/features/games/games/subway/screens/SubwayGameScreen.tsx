import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useWhereabouts } from '@/core/diagnostics';
import { formatNumber, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { Button, Icon, Text } from '@/shared/components';

import { useTurned } from '../../../kit/orientation';
import { Pop } from '../../../kit/Pop';
import { useOptionsRead } from '../../../kit/useGameOptions';
import { gamesService } from '../../../services';
import { RideClock, RideCount, RideCue, RideLives, RideWay, TurboMeter } from '../components/RideHud';
import { NO_BUTTONS, SIDE_PADDING, SubwayControls, type HeldButtons, type TapButton } from '../components/SubwayControls';
import { SubwayGame, type GameStatus, type SubwayGameHandle } from '../components/SubwayGame';
import { useKeyboardControls } from '../components/useKeyboardControls';
import { useRideSound } from '../components/useRideSound';
import { bestKey } from '../engine/best';
import { COURSE_IDS, type RunSetup } from '../engine/rules';
import { freshSeed, type RunResult, type SessionMode } from '../engine/session';
import { COURSE_LABEL, FALL_HINT, LEVEL_LABEL, RIDER_LABEL } from '../labels';
import { KitSheet, type Open } from '../../../kit/settings/KitSheet';
import { RIDE_KIT, useRideOptions } from '../options';
import { RIVAL_OF } from '../riders';
import { formatRaceTime } from '../room';
import { recordRun, useRideChoice, useSubwayBest } from '../store';
import { RideHome } from './RideHome';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 14, right: 14, gap: 10 },
  topRow: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const },
  corner: { width: 108 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud, borderWidth: 1, borderColor: t.colors.hudHair },
  centre: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, gap: 12 },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  building: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const, gap: 8 },
  light: { color: t.colors.onHud },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.xl, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.xl, gap: t.spacing.md },
  result: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  resultCard: { alignSelf: 'center' as const, width: '100%' as const, maxWidth: 520, borderRadius: t.radius.xxl, backgroundColor: t.colors.hud, borderWidth: 1, borderColor: t.colors.hudHair, padding: 16, gap: 12 },
  resultTitle: { color: t.colors.onHud, fontSize: 27, lineHeight: 32, ...displayText(t), textAlign: 'center' as const },
  stars: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 14 },
  star: { alignItems: 'center' as const, gap: 2, width: 86 },
  tiny: { color: t.colors.onHud, fontSize: 11, lineHeight: 14, textAlign: 'center' as const },
  cells: { flexDirection: 'row' as const, gap: 8 },
  cell: { flex: 1, alignItems: 'center' as const, paddingVertical: 8, borderRadius: t.radius.md, backgroundColor: t.colors.hudSoft },
  number: { color: t.colors.onHud, fontSize: 20, lineHeight: 25, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  centred: { textAlign: 'center' as const, color: t.colors.onHud },
  row: { flexDirection: 'row' as const, gap: 10 },
});

/** The server's answer for a finished run (sent only when signed in). */
type Verify = { state: 'idle' } | { state: 'sending' } | { state: 'recorded'; timeMs: number; today: number | null } | { state: 'failed'; message: string };

/**
 * Rüzgâr Kuryeleri (game id `subway`, docs/SUBWAY-GAME.md): a courier on a flying board, five worlds, three levels, obstacles that stand somewhere else
 * in every run. Full screen; it closes with its own button only (a sideways swipe would steer). The game runs on the phone without an account; when the
 * player is signed in, a finished run is sent as an input tape to the server, which rides it again and puts the time it finds on the leaderboards.
 */
export function SubwayGameScreen() {
  useWhereabouts({ kind: 'game', id: 'subway' });
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  useNoSwipeBack();

  const handle = useRideOptions();
  const { options } = handle;
  // The game turns the phone on its side; the store and the times, opened over it, stand upright like the rest of the app.
  const wide = width > height * 1.05;
  const focused = useIsFocused();
  const known = useOptionsRead('subway');
  const turned = useTurned(!known ? null : options.hold === 'wide' && focused);
  const edge = wide ? Math.max(insets.left, insets.right) : 0;
  const head = Math.max(insets.top, wide ? 6 : 0);
  const { choice, read, choose } = useRideChoice();
  const { table } = useSubwayBest();
  const me = useCurrentUserId();
  const game = useRef<SubwayGameHandle>(null);
  const held = useRef<HeldButtons>({ ...NO_BUTTONS });
  const [status, setStatus] = useState<GameStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<SessionMode>('home');
  const [result, setResult] = useState<RunResult | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [paused, setPausedState] = useState(false);
  const [settings, setSettings] = useState<Open>(null);
  const [verify, setVerify] = useState<Verify>({ state: 'idle' });
  const rival = RIVAL_OF[choice.rider];
  /** The world behind the home page; its obstacles are nobody's next run. */
  const shown = useMemo<RunSetup>(() => ({ course: choice.course, level: choice.level, seed: 7 }), [choice.course, choice.level]);
  const sound = useRideSound(choice.course, options, read && status !== 'error' && !paused);

  const setPaused = useCallback((p: boolean) => {
    setPausedState(p);
    game.current?.setPaused(p);
    Object.assign(held.current, NO_BUTTONS);
  }, []);

  // Leaving the app freezes a run (the pause card shows when it comes back): the game never runs time that was missed.
  const modeRef = useRef(mode);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && (modeRef.current === 'play' || modeRef.current === 'intro')) setPaused(true);
    });
    return () => sub.remove();
  }, [setPaused]);
  // A button held when the mode changes (the last fall, the result) must not stay held for the next run.
  useEffect(() => { modeRef.current = mode; Object.assign(held.current, NO_BUTTONS); }, [mode]);

  const onStatus = useCallback((s: GameStatus, e: string | null) => { setStatus(s); setError(e); }, []);
  const onResult = useCallback((r: RunResult) => {
    setResult(r);
    setNewBest(recordRun(r));
    const tape = r.finished ? game.current?.tape() : null;
    if (!tape || !me || gamesService.source === 'unavailable') { setVerify({ state: 'idle' }); return; }
    setVerify({ state: 'sending' });
    void gamesService.submitSubway({ mode: 'solo', roomId: null, tape, setup: r.setup }).then((answer) => {
      if (answer.ok) setVerify({ state: 'recorded', timeMs: answer.value.timeMs, today: answer.value.best?.day ?? null });
      else setVerify({ state: 'failed', message: answer.error.message });
    });
  }, [me]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.dismissTo(ROUTES.games);
  };
  const begin = (setup: RunSetup) => {
    setResult(null);
    setNewBest(false);
    setVerify({ state: 'idle' });
    setPaused(false);
    game.current?.start(setup);
  };
  /** Another run, other obstacles. */
  const start = () => begin({ ...shown, seed: freshSeed() });
  const goHome = () => { setPaused(false); setResult(null); game.current?.home(); };
  const nextCourse = COURSE_IDS[COURSE_IDS.indexOf(choice.course) + 1];

  const tap = useCallback((button: TapButton) => game.current?.tap(button), []);
  const riding = mode === 'intro' || mode === 'play';
  useKeyboardControls(held, tap, mode === 'play' && !paused);
  const hudWidth = Math.min(200, width * 0.42);
  const best = result ? table[bestKey(result.setup.course, result.setup.level)] : undefined;

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar hidden={wide} />
      {read && turned ? (
        <SubwayGame
          ref={game} setup={shown} rider={choice.rider} rival={rival} held={held} resting={mode === 'home'} hints={options.hints}
          onMode={setMode} onResult={onResult} onStatus={onStatus} onFrame={sound.frame} onSound={sound.tell} attempt={attempt}
        />
      ) : null}

      {mode === 'home' && status !== 'error' ? <RideHome choice={choice} choose={choose} handle={handle} onStart={() => { if (status === 'ready') start(); }} onClose={close} /> : null}
      {status === 'loading' ? (
        <View style={[styles.building, { top: height * 0.3 }]} pointerEvents="none">
          <ActivityIndicator color={colors.primary} />
          <Text variant="captionStrong" style={styles.light}>{t('games.solo.subway.loading')}</Text>
        </View>
      ) : null}

      {riding ? (
        <View style={[styles.top, { top: head + 8, left: 14 + edge, right: 14 + edge }]} pointerEvents="box-none">
          <View style={styles.topRow} pointerEvents="box-none">
            <View style={styles.corner}><RideLives /></View>
            <RideClock />
            <View style={[styles.corner, { alignItems: 'flex-end' }]}>
              <Pressable style={styles.round} onPress={() => setPaused(true)} accessibilityRole="button" accessibilityLabel={t('games.solo.subway.pause.button')}>
                <Icon name="pause" size={20} color={colors.onHud} />
              </Pressable>
            </View>
          </View>
          <View style={wide ? { alignSelf: 'center', width: Math.min(320, width * 0.4) } : null}><RideWay /></View>
        </View>
      ) : null}
      {riding && !paused ? (
        <>
          <View style={[styles.centre, wide ? { top: head + 8, left: 118 + edge, right: width / 2 + 52 } : { top: insets.top + 122 }]} pointerEvents="none"><RideCue small={wide} /></View>
          <View style={[styles.centre, { top: height * (wide ? 0.2 : 0.26) }]} pointerEvents="none"><RideCount still={still} /></View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + (wide ? 6 : 14), paddingHorizontal: SIDE_PADDING + edge }]} pointerEvents="box-none">
            <View style={{ alignItems: 'flex-end' }}><TurboMeter width={hudWidth} /></View>
            <SubwayControls held={held} onTap={tap} />
          </View>
        </>
      ) : null}

      {status === 'error' ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <Text variant="subheading">{t('games.solo.subway.errorTitle')}</Text>
            <Text variant="body" tone="secondary">{t('games.solo.subway.errorMessage')}</Text>
            {error ? <Text variant="caption" tone="muted" numberOfLines={3}>{error}</Text> : null}
            <Button label={t('games.solo.subway.retry')} onPress={() => { setStatus('loading'); setAttempt((a) => a + 1); }} fullWidth />
            <Button label={t('games.solo.subway.close')} variant="ghost" onPress={close} fullWidth />
          </View>
        </View>
      ) : null}

      {paused && riding && status === 'ready' ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <Text variant="subheading">{t('games.solo.subway.pause.title')}</Text>
            <Text variant="caption" tone="secondary">{`${COURSE_LABEL[choice.course]} · ${LEVEL_LABEL[choice.level]}`}</Text>
            <Button label={t('games.solo.subway.pause.resume')} icon="play" onPress={() => setPaused(false)} fullWidth />
            <Button label={t('games.solo.subway.pause.restart')} icon="refresh" variant="secondary" onPress={start} fullWidth />
            <Button label={t('arcade.kit.settings')} icon="gear" variant="secondary" onPress={() => setSettings('settings')} fullWidth />
            <Button label={t('games.solo.subway.result.menu')} variant="ghost" onPress={goHome} fullWidth />
          </View>
        </View>
      ) : null}
      <KitSheet spec={RIDE_KIT} handle={handle} open={settings} inline onOpen={setSettings} />

      {mode === 'result' && result ? (
        <View style={[styles.result, { bottom: insets.bottom + 14 }]}>
          <ScrollView style={{ alignSelf: 'stretch', maxHeight: height - insets.top - insets.bottom - 40, flexGrow: 0 }} contentContainerStyle={styles.resultCard}>
            <Text accessibilityRole="header" style={styles.resultTitle}>{result.won ? t('games.solo.subway.result.won') : result.finished ? t('games.solo.subway.result.late') : t('games.solo.subway.result.over')}</Text>
            <View style={styles.stars}>
              {[
                { on: result.finished, text: t('games.solo.subway.result.starFinish') },
                { on: result.won, text: t('games.solo.subway.result.starRival') },
                { on: result.finished && result.falls === 0, text: t('games.solo.subway.result.starClean') },
              ].map((s, i) => (
                <View key={s.text} style={[styles.star, { opacity: s.on ? 1 : 0.55 }]}>
                  <Pop still={still || !s.on} delay={250 + i * 260}><Icon name="star" filled={s.on} size={40} color={s.on ? colors.warning : colors.hudLine} /></Pop>
                  <Text style={styles.tiny}>{s.text}</Text>
                </View>
              ))}
            </View>
            <View style={styles.cells}>
              {[
                { value: formatRaceTime(result.time * 1000), label: t('games.solo.subway.result.time') },
                { value: `${formatNumber(result.sparks)}/${formatNumber(result.allSparks)}`, label: t('games.solo.subway.result.beads') },
                { value: formatNumber(result.falls), label: t('games.solo.subway.result.falls') },
              ].map((c, i) => (
                <View key={i} style={styles.cell}>
                  <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>{c.value}</Text>
                  <Text style={styles.tiny}>{c.label}</Text>
                </View>
              ))}
            </View>
            <Text variant="caption" style={styles.centred}>
              {result.finished && result.margin !== null
                ? t(result.won ? 'games.solo.subway.result.tipWon' : 'games.solo.subway.result.tipLate', { name: RIDER_LABEL[rival], margin: formatNumber(Math.abs(result.margin), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })
                : `${t('games.solo.subway.result.way', { value: Math.round(result.way * 100) })} ${result.reason ? FALL_HINT[result.reason] : ''}`}
            </Text>
            {newBest ? <Text variant="captionStrong" style={[styles.centred, { color: colors.primaryInk }]}>{t('games.solo.subway.result.newBest')}</Text>
              : best ? <Text variant="caption" style={styles.centred}>{t('games.solo.subway.home.best', { time: formatRaceTime(best.time * 1000) })}</Text> : null}
            {verify.state === 'sending' ? <Text variant="caption" style={styles.centred}>{t('games.subway.solo.sending')}</Text> : null}
            {verify.state === 'recorded' ? (
              <Text variant="caption" style={[styles.centred, { color: colors.success }]}>
                {verify.today !== null && verify.today < verify.timeMs
                  ? t('games.subway.solo.recordedToday', { time: formatRaceTime(verify.timeMs), best: formatRaceTime(verify.today) })
                  : t('games.subway.solo.recorded', { time: formatRaceTime(verify.timeMs) })}
              </Text>
            ) : null}
            {verify.state === 'failed' ? <Text variant="caption" style={[styles.centred, { color: colors.danger }]}>{t('games.subway.solo.failed', { reason: verify.message })}</Text> : null}
            {result.finished && !me ? <Text variant="caption" style={styles.centred}>{t('games.subway.solo.signIn')}</Text> : null}
            <Button label={t('games.solo.subway.result.again')} icon="play" onPress={start} fullWidth />
            <View style={styles.row}>
              {result.won && nextCourse ? <Button label={t('games.solo.subway.result.next')} variant="secondary" compact flex onPress={() => { choose({ course: nextCourse }); goHome(); }} />
                : <Button label={t('games.solo.subway.result.same')} variant="secondary" compact flex onPress={() => begin(result.setup)} />}
              <Button label={t('games.solo.subway.result.menu')} variant="secondary" compact flex onPress={goHome} />
            </View>
          </ScrollView>
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}
