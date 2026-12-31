import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { countdownCue, formatRaceTime, raceSecond, standings, subwayView } from './room';
import { DeskButtons } from '../../kit/talk/DeskButtons';
import { useHeld, useWide } from '../../kit/orientation';
import { RIDER_STATUS_LABEL, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import { gamesService } from '../../services';
import { BigCount, RideClock, RideCue, RideLives, RideWay, TurboMeter } from './components/RideHud';
import { RaceStage, type RaceStageHandle, type RaceState } from './components/RaceStage';
import { NO_BUTTONS, SIDE_PADDING, SubwayControls, type HeldButtons, type TapButton } from './components/SubwayControls';
import type { GameStatus } from './components/SubwayGame';
import { useKeyboardControls } from './components/useKeyboardControls';
import { useRideSound } from './components/useRideSound';
import { GhostTrack, decodePacket, encodePacket, ghostDelay, ghostInterval } from './engine/ghost';
import type { RunSetup } from './engine/rules';
import type { Run } from './engine/sim';
import type { OtherRider } from './rendering/view';
import { COURSE_LABEL, LEVEL_LABEL } from './labels';
import { KitSheet, type Open } from '../../kit/settings/KitSheet';
import { RIDE_KIT, useRideOptions } from './options';
import { useRideChoice } from './store';
import type { GameViewProps } from '../types';

/** The microphone hangs on the left edge (`VoiceDock`): the list of riders begins beside it. */
const MIC = 42;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, gap: 10 },
  topRow: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const },
  corner: { width: 108 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud, borderWidth: 1, borderColor: t.colors.hudHair },
  light: { color: t.colors.onHud },
  board: { position: 'absolute' as const, left: t.spacing.md, maxWidth: 220, padding: t.spacing.sm, gap: 2, borderRadius: t.radius.md, backgroundColor: t.colors.hud },
  boardRow: { flexDirection: 'row' as const, gap: t.spacing.xs, alignItems: 'center' as const },
  boardName: { flex: 1, color: t.colors.onHud },
  boardMe: { color: t.colors.warning, fontWeight: '800' as const },
  center: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  pill: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
  cueText: { color: t.colors.warning, fontSize: 24, lineHeight: 28, ...displayText(t), letterSpacing: 1 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, gap: 12, paddingHorizontal: SIDE_PADDING },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.xl, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.xl, gap: t.spacing.md },
  giveUp: { position: 'absolute' as const, right: t.spacing.md },
});

/** A countdown sound belongs to no moment of a run. */
const NO_RUN = { time: 0 } as Run;

type Submit = { state: 'idle' } | { state: 'sending' } | { state: 'verified'; timeMs: number } | { state: 'failed'; message: string };

/** How often the finished run is sent while the internet is away. */
const SEND_TRIES = 12;

/**
 * A race of Rüzgâr Kuryeleri in a game room, full screen. The server starts it (countdown deadline), keeps every rider's status and decides
 * the places from verified times. This phone rides, shows the others as ghosts, and sends its input tape when it crosses the line.
 */
export function SubwayRaceView({ snapshot, session, me, playing, offset, act, onLeave }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useNoSwipeBack();

  const view = subwayView(session.view);
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const handle = useRideOptions();
  const { options } = handle;
  const [settings, setSettings] = useState<Open>(null);
  // the race turns the phone on its side; the world is built once it has turned
  const wide = useWide();
  const stands = useHeld('subway', options.hold);
  const edge = wide ? Math.max(insets.left, insets.right) : 0;
  const head = Math.max(insets.top, wide ? 6 : 0);
  const { choice, read } = useRideChoice();
  // Course, level and obstacles never change during a race; the snapshots only repeat them.
  const { course, level, seed } = view.setup ?? { course: null, level: null, seed: 0 };
  const setup = useMemo<RunSetup | null>(() => (course && level ? { course, level, seed } : null), [course, level, seed]);
  const riders = useMemo(() => session.players.map((p) => p.id), [session.players]);
  const others = useMemo(() => riders.filter((id) => id !== me), [riders, me]);
  const mine = view.runs.find((r) => r.userId === me);
  const byId = useMemo(() => new Map(session.players.map((p) => [p.id, p])), [session.players]);

  const stage = useRef<RaceStageHandle>(null);
  const held = useRef<HeldButtons>({ ...NO_BUTTONS });
  const [status, setStatus] = useState<GameStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<RaceState>({ phase: 'riding', started: false });
  const [submit, setSubmit] = useState<Submit>({ state: 'idle' });
  const [timeUp, setTimeUp] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const tape = useRef<number[] | null>(null);

  // The race clock on the server's time base (the same moment on every phone).
  const clockRef = useRef({ startAt: view.startAt, offset });
  clockRef.current = { startAt: view.startAt, offset };
  const raceClock = useCallback(() => raceSecond(clockRef.current.startAt, clockRef.current.offset, Date.now()), []);
  const second = raceSecond(view.startAt, offset, now);
  const cue = countdownCue(second);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), cue === null ? 1000 : 100);
    return () => clearInterval(id);
  }, [cue]);

  // Ghosts: my poses out, the others' in (validated, drawn a little in the past).
  const tracks = useRef(new Map<string, GhostTrack>());
  const n = riders.length;
  const othersNow = useCallback((): OtherRider[] => {
    const s = raceClock();
    if (s === null) return [];
    const at = s - ghostDelay(n);
    const out: OtherRider[] = [];
    for (const track of tracks.current.values()) {
      const pose = track.at(at);
      if (pose) out.push(pose);
    }
    return out;
  }, [raceClock, n]);
  const roomId = snapshot.room.id;
  useEffect(() => {
    if (!me || !roomId) return;
    const channel = gamesService.subwayGhosts(roomId, (raw) => {
      const packet = decodePacket(raw, others);
      if (!packet) return;
      let track = tracks.current.get(packet.user);
      if (!track) {
        track = new GhostTrack();
        tracks.current.set(packet.user, track);
      }
      track.add(packet.status, packet.poses, raceClock() ?? 0);
    });
    const id = setInterval(() => {
      const mineNow = stage.current?.takePoses();
      if (mineNow && (mineNow.poses.length || mineNow.status !== 'riding')) channel.send(encodePacket(me, mineNow.status, mineNow.poses, choice.rider));
    }, ghostInterval(n));
    return () => {
      clearInterval(id);
      channel.close();
    };
  }, [me, roomId, others, n, raceClock, choice.rider]);

  // The tape goes to the verifier; a network failure is retried for about half a minute (the internet may be gone just at the line), a refusal is shown.
  const send = useCallback(async () => {
    if (!tape.current || !roomId || !setup) return;
    setSubmit({ state: 'sending' });
    for (let i = 0; i < SEND_TRIES; i++) {
      const r = await gamesService.submitSubway({ mode: 'race', roomId, tape: tape.current, setup });
      if (r.ok) {
        setSubmit({ state: 'verified', timeMs: r.value.timeMs });
        return;
      }
      if (r.error.code !== 'network') {
        setSubmit({ state: 'failed', message: r.error.message });
        return;
      }
      await new Promise((done) => setTimeout(done, Math.min(2500, 800 * (i + 1))));
    }
    setSubmit({ state: 'failed', message: gameErrorText('server_error') });
  }, [roomId, setup]);

  const onFinish = useCallback(
    (finished: number[]) => {
      tape.current = finished;
      // The server notes its own clock for the crossing (the slow-motion bound), then the tape goes to the judge.
      void act({ type: 'crossed' });
      void send();
    },
    [send, act],
  );

  // The race clock may not pass the cut (3 minutes, or one minute after the first finisher).
  const out = timeUp || frame.phase === 'out' || mine?.status === 'dnf';
  useEffect(() => {
    if (!frame.started || frame.phase === 'finished' || timeUp) return;
    const id = setInterval(() => {
      if ((stage.current?.time() ?? 0) * 1000 <= view.cutMs) return;
      stage.current?.stop();
      setTimeUp(true);
    }, 250);
    return () => clearInterval(id);
  }, [frame, view.cutMs, timeUp]);

  useEffect(() => {
    Object.assign(held.current, NO_BUTTONS);
  }, [frame.phase]);

  const riding = playing && frame.started && (frame.phase === 'riding' || frame.phase === 'down') && !out && mine?.status === 'racing';
  const tap = useCallback((button: TapButton) => stage.current?.tap(button), []);
  useKeyboardControls(held, tap, riding);
  const sound = useRideSound(setup?.course ?? 'canyon', options, status !== 'error');
  const count = cue === 'go' ? 0 : cue === null || cue === 'ready' ? null : Number(cue);
  useEffect(() => {
    if (count !== null) sound.tell(count > 0 ? 'count' : 'go', NO_RUN);
  }, [count, sound]);

  const giveUp = () =>
    confirmAction({
      title: t('games.subway.race.giveUp'),
      message: t('games.subway.race.giveUpConfirm'),
      confirmLabel: t('games.subway.race.giveUp'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () =>
        void (async () => {
          stage.current?.stop();
          await act({ type: 'giveup' });
        })(),
    });

  const remaining = view.cutMs < view.limitMs && second !== null ? Math.max(0, view.cutMs / 1000 - second) : null;
  const seconds = (ms: number) => formatRaceTime(ms);

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar hidden={wide} />
      {setup && read && stands ? (<RaceStage
        ref={stage}
        setup={setup}
        rider={choice.rider}
        hints={options.hints}
        held={held}
        raceClock={raceClock}
        others={othersNow}
        onState={setFrame}
        onFrame={sound.frame}
        onSound={sound.tell}
        onStatus={(s, e) => {
          setStatus(s);
          setError(e ?? null);
        }}
        onFinish={onFinish}
        onOut={() => undefined}
        attempt={attempt}
      />) : null}

      <View style={[styles.top, { top: head + 8, marginHorizontal: edge }]} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <View style={styles.corner}>
            <Pressable style={styles.round} onPress={() => onLeave?.()} accessibilityRole="button" accessibilityLabel={t('games.subway.race.leave')}>
              <Icon name="close" size={22} color={colors.onHud} />
            </Pressable>
          </View>
          <RideClock />
          <View style={[styles.corner, { alignItems: 'flex-end' }]}><RideLives /></View>
        </View>
        <View style={wide ? { alignSelf: 'center', width: Math.min(320, width * 0.4) } : null}><RideWay /></View>
      </View>

      <View style={[styles.board, { top: head + (wide ? 74 : 92), marginLeft: edge + MIC }]} pointerEvents="none">
        {standings(view.runs).map((r) => {
          const name = r.userId === me ? t('games.subway.race.you') : personName(byId.get(r.userId));
          const right = r.status === 'finished' && r.timeMs !== null ? seconds(r.timeMs) : RIDER_STATUS_LABEL[r.status];
          return (
            <View key={r.userId} style={styles.boardRow}>
              <Text variant="caption" style={[styles.boardName, r.userId === me && styles.boardMe]} numberOfLines={1}>{name}</Text>
              <Text variant="caption" style={[styles.light, r.userId === me && styles.boardMe]}>{right}</Text>
            </View>
          );
        })}
        {remaining !== null && mine?.status === 'racing' ? <Text variant="captionStrong" style={styles.boardMe}>{t('games.subway.race.left', { time: seconds(remaining * 1000) })}</Text> : null}
      </View>

      {status === 'ready' && cue ? (
        <View style={[styles.center, { top: wide ? height * 0.24 : insets.top + 170 }]} pointerEvents="none">
          {cue === 'ready' ? (
            <View style={styles.pill}>
              <Text style={styles.cueText}>{t('games.subway.race.ready')}</Text>
              {setup ? <Text variant="caption" style={[styles.light, { textAlign: 'center' }]}>{`${COURSE_LABEL[setup.course]} · ${LEVEL_LABEL[setup.level]}`}</Text> : null}
            </View>
          ) : <BigCount count={count} still={still} />}
        </View>
      ) : null}

      {riding ? <View style={[styles.center, wide ? { top: head + 8, left: 118 + edge, right: width / 2 + 52 } : { top: insets.top + 122 }]} pointerEvents="none"><RideCue small={wide} /></View> : null}

      {frame.phase === 'down' && !out ? (
        <View style={[styles.center, { top: wide ? height * 0.36 : insets.top + 180 }]} pointerEvents="none">
          <View style={styles.pill}><Text style={styles.cueText}>{t('games.subway.race.down')}</Text></View>
        </View>
      ) : null}

      {riding ? (
        <>
          <View style={[styles.giveUp, { top: head + (wide ? 74 : 92), marginRight: edge }]}>
            <View style={{ alignSelf: 'flex-end', marginBottom: 6, flexDirection: 'row', gap: 6 }}>
              <DeskButtons />
              <Pressable style={styles.round} onPress={() => setSettings('settings')} accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')}>
                <Icon name="gear" size={20} color={colors.onHud} />
              </Pressable>
            </View>
            <Button label={t('games.subway.race.giveUp')} variant="ghost" compact onPress={giveUp} />
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + (wide ? 6 : 12), paddingHorizontal: SIDE_PADDING + edge }]} pointerEvents="box-none">
            <View style={{ alignItems: 'flex-end' }}><TurboMeter width={Math.min(200, width * 0.42)} /></View>
            <SubwayControls held={held} onTap={tap} />
          </View>
        </>
      ) : null}

      {status === 'loading' && setup ? (
        <View style={styles.scrim}>
          <Text variant="bodyStrong" style={styles.light}>{t('games.solo.subway.loading')}</Text>
        </View>
      ) : null}

      {status === 'error' || !setup ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <Text variant="subheading">{t('games.solo.subway.errorTitle')}</Text>
            <Text variant="body" tone="secondary">{t('games.solo.subway.errorMessage')}</Text>
            {error ? <Text variant="caption" tone="muted" numberOfLines={4}>{error}</Text> : null}
            <Button label={t('games.solo.subway.retry')} onPress={() => { setStatus('loading'); setAttempt((a) => a + 1); }} fullWidth />
          </View>
        </View>
      ) : null}

      {frame.phase === 'finished' || submit.state !== 'idle' || mine?.status === 'finished' ? (
        <View style={[styles.center, { bottom: insets.bottom + 24 }]}>
          <View style={styles.card}>
            <Text variant="subheading">{t('games.subway.race.finished')}</Text>
            {submit.state === 'sending' ? <Text variant="body" tone="secondary">{t('games.subway.race.verifying')}</Text> : null}
            {submit.state === 'verified' || mine?.status === 'finished' ? (
              <Text variant="bodyStrong" tone="accent">{t('games.subway.race.verified', { time: seconds(submit.state === 'verified' ? submit.timeMs : (mine?.timeMs ?? 0)) })}</Text>
            ) : null}
            {submit.state === 'failed' ? (
              <>
                <Text variant="body" tone="danger">{submit.message}</Text>
                <Button label={t('games.subway.race.retrySend')} icon="refresh" onPress={() => void send()} fullWidth />
              </>
            ) : null}
            <Text variant="caption" tone="muted">{t('games.subway.race.waitingOthers')}</Text>
          </View>
        </View>
      ) : out ? (
        <View style={[styles.center, { bottom: insets.bottom + 24 }]}>
          <View style={styles.card}>
            <Text variant="subheading">{mine?.status === 'dnf' && !timeUp ? t('games.subway.race.gaveUp') : timeUp ? t('games.subway.race.timeUp') : t('games.subway.race.out')}</Text>
            <Text variant="body" tone="secondary">{t('games.subway.race.outHint')}</Text>
          </View>
        </View>
      ) : null}
      <KitSheet spec={RIDE_KIT} handle={handle} open={settings} inline onOpen={setSettings} />
    </GestureHandlerRootView>
  );
}
