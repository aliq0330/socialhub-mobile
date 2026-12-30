import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Sheet, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { racingStandings, racingView } from './room';
import { raceSecond } from '../subway/room';
import { DeskButtons } from '../../kit/talk/DeskButtons';
import { DRIVER_STATUS_LABEL, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import { gamesService } from '../../services';
import { formatLapTime } from './engine/best';
import { decodeGhost, encodeGhost, ghostCars, GhostTrack, type GhostCar, type GhostPose } from './engine/ghost';
import { NO_CONTROLS, type HeldControls, type SteerSensitivity } from './engine/input';
import type { RaceResult } from './engine/race';
import { SAVED_RACE_VERSION, type SavedRace } from './engine/resume';
import { liveOrder, livePosition, type LiveDriver, type LiveRow } from './engine/standings';
import type { RaceTape } from './engine/tape';
import { raceSettingsOf } from './engine/verify';
import { DriveOptions } from './components/DriveOptions';
import { RacingControls } from './components/RacingControls';
import { HudCenter, HudMap, HudSpeed, HudTop, hudLayout } from './components/RacingHud';
import { CameraToggle } from './components/CameraToggle';
import { OrientationToggle } from './components/OrientationToggle';
import { useRaceOrientation } from './components/orientation';
import { RacingLoading } from './components/RacingLoading';
import { RacingStage, type MyLiveCar, type OnlineRace, type RaceSetup, type RacingStageHandle, type StageStatus } from './components/RacingStage';
import { useRacingKeyboard } from './components/useRacingKeyboard';
import { sameRows, setRacingHud, useRacingHud } from './hudStore';
import { DEFAULT_RACING_PREFS, dropSavedRace, keepSavedRace, loadSavedRace, sanitizeRacingPrefs, useRacingPrefs } from './store';
import type { GameViewProps } from '../types';

/** The microphone hangs on the left edge (`VoiceDock`): the list of drivers begins beside it. */
const MIC = 58;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  side: { gap: t.spacing.sm, alignItems: 'flex-end' as const },
  buttons: { flexDirection: 'row' as const, gap: t.spacing.sm },
  leftCol: { position: 'absolute' as const, left: t.spacing.md, maxWidth: 180, gap: t.spacing.xs, alignItems: 'flex-start' as const },
  board: { alignSelf: 'stretch' as const, padding: t.spacing.sm, gap: 2, borderRadius: t.radius.md, backgroundColor: t.colors.overlay },
  boardRow: { flexDirection: 'row' as const, gap: t.spacing.xs, alignItems: 'center' as const },
  boardName: { flex: 1, color: t.colors.onAccent },
  boardMe: { color: t.colors.warning, fontWeight: '800' as const },
  boardPlace: { minWidth: 18, color: t.colors.onAccent },
  light: { color: t.colors.onAccent },
  center: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const, paddingHorizontal: t.spacing.lg },
  pill: { alignItems: 'center' as const, gap: 2, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.lg, backgroundColor: t.colors.overlay },
  cueText: { color: t.colors.warning, fontSize: 22, lineHeight: 26, ...displayText(t), letterSpacing: 1, textAlign: 'center' as const },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  gauge: { position: 'absolute' as const, alignItems: 'center' as const },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  centerCol: { alignItems: 'center' as const, gap: t.spacing.md },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.xl, gap: t.spacing.md },
});

type Submit = { state: 'idle' } | { state: 'sending' } | { state: 'verified'; timeMs: number; driftScore: number } | { state: 'failed'; message: string };

/** Time left once somebody has finished; ticks by itself, so the race view does not have to. */
function CutClock({ cutMs, raceClock }: { cutMs: number; raceClock: () => number | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const read = useCallback(() => {
    const s = raceClock();
    return s === null ? null : Math.max(0, cutMs - s * 1000);
  }, [cutMs, raceClock]);
  const [left, setLeft] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setLeft(read()), 100);
    return () => clearInterval(id);
  }, [read]);
  if (left === null) return null;
  return <Text variant="captionStrong" style={styles.boardMe}>{t('games.racingRoom.race.left', { time: formatLapTime(left) })}</Text>;
}

/**
 * A SocialHub Racing race in a game room, full screen (owner's decision: the other drivers are ghosts, docs/RACING-GAME.md §3).
 * The server starts it (`start_at`), keeps every driver's status and decides the places from verified results. This phone drives
 * its own car on its grid slot, records the tape, sends its pose to the room's ghost topic, draws the others as translucent
 * ghosts and sends the tape to racing-verify when it crosses the line. It closes only with its X (RULES.md C.5).
 */
export function RacingRaceView({ snapshot, session, me, playing, offset, act, onLeave }: GameViewProps) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useNoSwipeBack();

  const view = racingView(session.view);
  const others = useMemo(() => session.players.map((p) => p.id).filter((id) => id !== me), [session.players, me]);
  const mine = view.runs.find((r) => r.userId === me) ?? null;
  const byId = useMemo(() => new Map(session.players.map((p) => [p.id, p])), [session.players]);
  const roomId = snapshot.room.id;

  // A race this phone already drove (the app was closed, the screen opened again): its tape is replayed and the race goes on.
  const sessionId = session.id;
  const mySlot = mine?.slot ?? null;
  const [saved, setSaved] = useState<{ loaded: boolean; race: SavedRace | null }>({ loaded: false, race: null });
  useEffect(() => {
    if (!me || mySlot === null || saved.loaded) return;
    let alive = true;
    void loadSavedRace({ session: sessionId, user: me, slot: mySlot }).then((race) => alive && setSaved({ loaded: true, race }));
    return () => {
      alive = false;
    };
  }, [me, mySlot, sessionId, saved.loaded]);

  // The car: the one of the kept race, else the one chosen in the lobby (the server replays with it), else the one last chosen in
  // practice (stored on this phone; a server from before phase 4 has no lobby cars). Fixed once it is read.
  const [rawPrefs, setPrefs, prefsLoaded] = useRacingPrefs(DEFAULT_RACING_PREFS);
  const prefs = sanitizeRacingPrefs(rawPrefs);
  // Landscape while the race view is open (phase 7): the 3D view is built once the phone has turned.
  const orientReady = useRaceOrientation(true, prefs.landscape);
  const setupRef = useRef<RaceSetup | null>(null);
  if (prefsLoaded && saved.loaded && mine && !setupRef.current) {
    const car = saved.race ?? (me ? view.cars[me] : undefined) ?? prefs;
    setupRef.current = { settings: raceSettingsOf(view.settings), vehicleId: car.vehicleId, paint: car.paint };
  }
  const setup = setupRef.current;
  const resumed = saved.race !== null;

  const stage = useRef<RacingStageHandle>(null);
  const held = useRef<HeldControls>({ ...NO_CONTROLS });
  const sensitivity = useRef<SteerSensitivity>(prefs.sensitivity);
  sensitivity.current = prefs.sensitivity;
  const [status, setStatus] = useState<StageStatus>('loading');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [crossed, setCrossed] = useState(false);
  const [submit, setSubmit] = useState<Submit>({ state: 'idle' });
  const [timeUp, setTimeUp] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const tape = useRef<RaceTape | null>(null);

  // The race clock on the server's time base (the same moment on every phone).
  const clockRef = useRef({ startAt: view.startAt, offset });
  clockRef.current = { startAt: view.startAt, offset };
  const raceClock = useCallback(() => raceSecond(clockRef.current.startAt, clockRef.current.offset, Date.now()), []);
  const second = raceSecond(view.startAt, offset, now);
  const beforeLights = second === null || second < -3;
  useEffect(() => {
    if (!beforeLights) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [beforeLights]);

  // Out of the race (time up, gave up, left): the car only brakes and nothing more is recorded or sent for verification.
  const out = timeUp || gaveUp || mine?.status === 'dnf' || mine?.status === 'left';
  const stopped = useRef(false);
  stopped.current = out;

  // Ghosts: the others' cars in (validated), mine out GHOST_HZ times a second.
  const tracks = useRef(new Map<string, GhostTrack>());
  // The live order (server statuses + ghosts), refreshed with the HUD; the board beside the track shows it.
  const drift = view.settings.mode === 'drift';
  const liveRef = useRef<{ drivers: LiveDriver[]; drift: boolean }>({ drivers: [], drift });
  liveRef.current = {
    drivers: view.runs.map((r) => ({ id: r.userId, slot: r.slot, status: r.status, timeMs: r.timeMs, driftScore: r.driftScore, place: r.place, crossedMs: r.crossedMs })),
    drift,
  };
  const [rows, setRows] = useState<LiveRow[]>([]);
  const channel = useRef<{ send(p: ReturnType<typeof encodeGhost>): void; close(): void } | null>(null);
  const othersRef = useRef(others);
  othersRef.current = others;
  const carsRef = useRef(view.cars);
  carsRef.current = view.cars;
  useEffect(() => {
    if (!me || !roomId) return;
    const ch = gamesService.racingGhosts(roomId, (raw) => {
      const packet = decodeGhost(raw, othersRef.current);
      if (!packet) return;
      let track = tracks.current.get(packet.user);
      if (!track) {
        track = new GhostTrack();
        tracks.current.set(packet.user, track);
      }
      // A driver's car is the one the lobby locked (the packet's own car only without one).
      const locked = carsRef.current[packet.user];
      track.add(packet.pose, locked?.vehicleId ?? packet.vehicleId, locked?.paint ?? packet.paint, packet.status);
    });
    channel.current = ch;
    return () => {
      channel.current = null;
      ch.close();
    };
  }, [me, roomId]);

  const online = useMemo<OnlineRace | null>(() => {
    if (!mine || !me) return null;
    return {
      vehicles: [...new Set(othersRef.current.map((id) => carsRef.current[id]?.vehicleId).filter((v): v is string => !!v))],
      weather: [...sessionId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7),
      slot: mine.slot,
      raceClock,
      ghosts: (raceTime: number) => ghostCars(tracks.current, raceTime),
      onPose: (pose: GhostPose, finished: boolean) => {
        const s = setupRef.current;
        if (!s) return;
        channel.current?.send(encodeGhost(me, s.vehicleId, s.paint, stopped.current ? 'out' : finished ? 'finished' : 'driving', pose));
      },
      place: (car: MyLiveCar, ghosts: readonly GhostCar[]) => {
        const order = liveOrder(liveRef.current.drivers, { id: me, distance: car.distance, lap: car.lap, crossedMs: car.crossedMs, out: stopped.current }, ghosts, liveRef.current.drift);
        // The board only changes when a place, a lap or a state does.
        setRows((old) => (sameRows(old, order) ? old : order));
        return livePosition(order, me);
      },
      stopped,
      resume: saved.race?.tape ?? null,
      onTape: (tape: RaceTape) => {
        const s = setupRef.current;
        if (!s || stopped.current) return;
        keepSavedRace({ v: SAVED_RACE_VERSION, session: sessionId, user: me, slot: mine.slot, vehicleId: s.vehicleId, paint: s.paint, tape });
      },
    };
    // The slot never changes during a race; the kept race is read once before the stage starts.
  }, [mine?.slot, me, raceClock, saved.race, sessionId]);

  // The tape goes to the verifier; a network failure is retried a few times, a refusal is shown.
  const send = useCallback(async () => {
    const s = setupRef.current;
    if (!tape.current || !roomId || !s) return;
    setSubmit({ state: 'sending' });
    for (let i = 0; i < 3; i++) {
      const r = await gamesService.submitRacing({ roomId, car: { vehicleId: s.vehicleId, paint: s.paint }, tape: tape.current });
      if (r.ok) {
        setSubmit({ state: 'verified', timeMs: r.value.timeMs, driftScore: r.value.driftScore });
        return;
      }
      if (r.error.code !== 'network') {
        setSubmit({ state: 'failed', message: r.error.message });
        return;
      }
      await new Promise((done) => setTimeout(done, 800 * (i + 1)));
    }
    setSubmit({ state: 'failed', message: gameErrorText('server_error') });
  }, [roomId]);

  const onFinish = useCallback(
    (_results: RaceResult[], finished?: RaceTape) => {
      setCrossed(true);
      Object.assign(held.current, NO_CONTROLS);
      if (!finished) return;
      tape.current = finished;
      // The server notes its own clock for the crossing (the slow-motion bound), then the tape goes to the verifier.
      void act({ type: 'crossed' });
      void send();
    },
    [send, act],
  );

  // Into the background: no thumb is on the screen any more, and the tape so far is kept on the phone.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') return;
      Object.assign(held.current, NO_CONTROLS);
      stage.current?.saveTape();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => () => setRacingHud(null), []);
  const onStatus = useCallback((s: StageStatus, e: string | null) => {
    setStatus(s);
    setError(e);
  }, []);

  // The race clock may not pass the cut (10 minutes, or one minute after the first finisher).
  const pastCut = useRacingHud((s) => s.frame !== null && s.frame.phase === 'racing' && s.frame.time * 1000 > view.cutMs);
  useEffect(() => {
    if (pastCut && !crossed && !timeUp) setTimeUp(true);
  }, [pastCut, crossed, timeUp]);

  useEffect(() => {
    if (out) Object.assign(held.current, NO_CONTROLS);
  }, [out]);

  // The kept tape is dropped once the race is settled for me (verified, given up, out, the race over).
  const settled = submit.state === 'verified' || out || (mine !== null && mine.status !== 'racing') || session.status !== 'in_progress';
  useEffect(() => {
    if (settled) dropSavedRace();
  }, [settled]);

  const driving = playing && !!setup && status === 'ready' && !beforeLights && !crossed && !out && mine?.status === 'racing';
  useRacingKeyboard(held, driving);

  const giveUp = () =>
    confirmAction({
      title: t('games.racingRoom.race.giveUp'),
      message: t('games.racingRoom.race.giveUpConfirm'),
      confirmLabel: t('games.racingRoom.race.giveUp'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () =>
        void (async () => {
          // Out at once (the car brakes, nothing more is recorded); back in only if the server refused.
          setGaveUp(true);
          stopped.current = true;
          if ((await act({ type: 'giveup' })) !== null) setGaveUp(false);
        })(),
    });

  const cutting = view.cutMs < view.limitMs;
  const { landscape, mapSize, centerTop } = hudLayout(width, height, insets.top);
  const carName = td(`games.racing.cars.${setup?.vehicleId ?? prefs.vehicleId}.name`);
  const verifiedTime = submit.state === 'verified' ? submit.timeMs : mine?.status === 'finished' ? mine.timeMs : null;
  const verifiedDrift = submit.state === 'verified' ? submit.driftScore : (mine?.driftScore ?? 0);

  return (
    <GestureHandlerRootView style={styles.root}>
      {setup && online && orientReady ? (
        <RacingStage
          ref={stage}
          setup={setup}
          online={online}
          quality={prefs.picture}
          resolution={prefs.resolution}
          held={held}
          sensitivity={sensitivity}
          onHud={setRacingHud}
          onFinish={onFinish}
          onStatus={onStatus}
          onProgress={setLoaded}
          attempt={attempt}
          sound={prefs.sound}
          music={prefs.music}
          haptics={prefs.haptics}
          camera={prefs.camera}
        />
      ) : null}

      <View style={[styles.top, { top: insets.top + 8, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} pointerEvents="box-none">
        <Pressable style={styles.round} onPress={() => onLeave?.()} accessibilityRole="button" accessibilityLabel={t('games.racingRoom.race.leave')}>
          <Icon name="close" size={22} color={colors.onAccent} />
        </Pressable>
        {status === 'ready' ? <HudTop /> : <View />}
        <View style={styles.side} pointerEvents="box-none">
          <View style={styles.buttons} pointerEvents="box-none">
            <OrientationToggle landscape={prefs.landscape} onChange={(landscape) => setPrefs({ landscape })} style={styles.round} />
            <CameraToggle mode={prefs.camera} onChange={(camera) => setPrefs({ camera })} style={styles.round} />
            <Pressable style={styles.round} onPress={() => setOptionsOpen(true)} accessibilityRole="button" accessibilityLabel={t('games.racing.drive.title')}>
              <Icon name="gear" size={20} color={colors.onAccent} />
            </Pressable>
            <DeskButtons />
          </View>
          {status === 'ready' && setup ? (
            <View pointerEvents="none">
              <HudMap trackId={setup.settings.trackId} size={mapSize} />
            </View>
          ) : null}
        </View>
      </View>

      <View style={[styles.leftCol, { top: insets.top + (landscape ? 60 : 108), left: insets.left + MIC }]} pointerEvents="none">
        <View style={styles.board} pointerEvents="none">
          {(rows.length ? rows : racingStandings(view.runs, view.settings.mode).map((r) => ({ id: r.userId, state: r.status === 'finished' ? 'finished' : 'driving', lap: null }) as LiveRow)).map((row, i) => {
            const r = view.runs.find((x) => x.userId === row.id);
            const name = row.id === me ? t('games.racingRoom.race.you') : personName(byId.get(row.id));
            let right: string;
            if (row.state === 'finished' && r?.timeMs != null) right = drift ? formatNumber(r.driftScore ?? 0) : formatLapTime(r.timeMs);
            else if (row.state === 'crossed') right = t('games.racingRoom.race.crossing');
            else if (row.state === 'out') right = r && r.status !== 'racing' ? DRIVER_STATUS_LABEL[r.status] : t('games.racingRoom.race.outShort');
            else right = row.lap !== null ? t('games.racingRoom.race.lap', { lap: Math.max(1, Math.min(view.settings.laps, row.lap)), laps: view.settings.laps }) : DRIVER_STATUS_LABEL.racing;
            return (
              <View key={row.id} style={styles.boardRow}>
                <Text variant="caption" style={[styles.boardPlace, row.id === me && styles.boardMe]}>{t('games.racingRoom.race.place', { place: i + 1 })}</Text>
                <Text variant="caption" style={[styles.boardName, row.id === me && styles.boardMe]} numberOfLines={1}>{name}</Text>
                <Text variant="caption" style={[styles.light, row.id === me && styles.boardMe]}>{right}</Text>
              </View>
            );
          })}
          {resumed && mine?.status === 'racing' && !crossed && !out ? <Text variant="caption" style={styles.light}>{t('games.racingRoom.race.resumed')}</Text> : null}
          {cutting && mine?.status === 'racing' && !crossed && !out ? (
            <CutClock cutMs={view.cutMs} raceClock={raceClock} />
          ) : null}
        </View>
      </View>

      {status === 'ready' && beforeLights && !out ? (
        <View style={[styles.center, { top: centerTop }]} pointerEvents="none">
          <View style={styles.pill}>
            <Text style={styles.cueText}>{t('games.racingRoom.race.waiting')}</Text>
            <Text variant="caption" style={styles.light}>{t('games.racingRoom.race.car', { car: carName })}</Text>
            <Text variant="caption" style={styles.light}>{t('games.racingRoom.race.ghosts')}</Text>
          </View>
        </View>
      ) : null}

      {status === 'ready' && !crossed && !out ? <HudCenter top={centerTop} /> : null}

      {status === 'ready' && !crossed && !out ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} pointerEvents="box-none">
          <View style={[styles.gauge, landscape ? { left: insets.left + 194, bottom: insets.bottom + 10 } : { left: insets.left + 28, bottom: insets.bottom + 104 }]} pointerEvents="none">
            <HudSpeed showDrift={drift} size={landscape ? (width < 740 ? 84 : 104) : 124} />
          </View>
          <RacingControls held={held} steering={prefs.steering} autoGas={prefs.autoGas} onNoTilt={() => setPrefs({ steering: 'slide' })} />
        </View>
      ) : null}

      {status === 'loading' || !setup ? <RacingLoading vehicleId={setup?.vehicleId ?? prefs.vehicleId} trackId={view.settings.track} progress={loaded} maxWidth={width} hint={t('games.racingRoom.race.carHint')} /> : null}

      {status === 'error' ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <Text variant="subheading">{t('games.racing.errorTitle')}</Text>
            <Text variant="body" tone="secondary">{t('games.racing.errorMessage')}</Text>
            {error ? <Text variant="caption" tone="muted" numberOfLines={3}>{error}</Text> : null}
            <Button label={t('games.racing.retry')} onPress={() => { setStatus('loading'); setAttempt((a) => a + 1); }} fullWidth />
          </View>
        </View>
      ) : null}

      {crossed || submit.state !== 'idle' || mine?.status === 'finished' ? (
        <View style={[styles.center, { bottom: insets.bottom + 24 }]}>
          <View style={styles.card}>
            <Text variant="subheading">{t('games.racingRoom.race.finished')}</Text>
            {submit.state === 'sending' ? <Text variant="body" tone="secondary">{t('games.racingRoom.race.verifying')}</Text> : null}
            {verifiedTime !== null ? (
              <Text variant="bodyStrong" tone="accent">
                {drift
                  ? t('games.racingRoom.race.verifiedDrift', { time: formatLapTime(verifiedTime), score: formatNumber(verifiedDrift) })
                  : t('games.racingRoom.race.verified', { time: formatLapTime(verifiedTime) })}
              </Text>
            ) : null}
            {submit.state === 'failed' ? (
              <>
                <Text variant="body" tone="danger">{submit.message}</Text>
                <Button label={t('games.racingRoom.race.retrySend')} icon="refresh" onPress={() => void send()} fullWidth />
              </>
            ) : null}
            <Text variant="caption" tone="muted">{t('games.racingRoom.race.waitingOthers')}</Text>
          </View>
        </View>
      ) : out ? (
        <View style={[styles.center, { bottom: insets.bottom + 24 }]}>
          <View style={styles.card}>
            <Text variant="subheading">{timeUp ? t('games.racingRoom.race.timeUp') : gaveUp || mine?.status === 'dnf' ? t('games.racingRoom.race.gaveUp') : t('games.racingRoom.race.out')}</Text>
            <Text variant="body" tone="secondary">{t('games.racingRoom.race.outHint')}</Text>
          </View>
        </View>
      ) : null}
      <Sheet visible={optionsOpen} title={t('games.racing.drive.title')} onClose={() => setOptionsOpen(false)}>
        <ScrollView style={{ flexGrow: 0 }}>
          <DriveOptions prefs={prefs} onChange={setPrefs} />
          {driving ? <Button label={t('games.racingRoom.race.giveUp')} variant="secondary" onPress={() => { setOptionsOpen(false); /* iOS drops a question asked while the sheet still closes */ setTimeout(giveUp, 400); }} /> : null}
        </ScrollView>
      </Sheet>
    </GestureHandlerRootView>
  );
}
