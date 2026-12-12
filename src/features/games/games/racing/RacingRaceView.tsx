import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { racingStandings, racingView } from '../../engine/racing';
import { raceSecond } from '../../engine/subway';
import { DRIVER_STATUS_LABEL, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import { gamesService } from '../../services';
import { formatLapTime } from '../../racing/engine/best';
import { decodeGhost, encodeGhost, ghostCars, GhostTrack, livePlace, type GhostCar, type GhostPose } from '../../racing/engine/ghost';
import { NO_CONTROLS, type HeldControls, type SteerSensitivity } from '../../racing/engine/input';
import type { RaceResult } from '../../racing/engine/race';
import type { RaceTape } from '../../racing/engine/tape';
import { raceSettingsOf } from '../../racing/engine/verify';
import { RacingControls } from '../../racing/components/RacingControls';
import { HudCenter, HudMap, HudSpeed, HudTop } from '../../racing/components/RacingHud';
import { RacingStage, type OnlineRace, type RaceSetup, type RacingHudFrame, type RacingStageHandle, type StageStatus } from '../../racing/components/RacingStage';
import { useRacingKeyboard } from '../../racing/components/useRacingKeyboard';
import { DEFAULT_RACING_PREFS, sanitizeRacingPrefs, useRacingPrefs } from '../../racing/store';
import type { GameViewProps } from '../types';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  side: { gap: t.spacing.sm, alignItems: 'flex-end' as const },
  leftCol: { position: 'absolute' as const, left: t.spacing.md, maxWidth: 180, gap: t.spacing.xs, alignItems: 'flex-start' as const },
  board: { alignSelf: 'stretch' as const, padding: t.spacing.sm, gap: 2, borderRadius: t.radius.md, backgroundColor: t.colors.overlay },
  boardRow: { flexDirection: 'row' as const, gap: t.spacing.xs, alignItems: 'center' as const },
  boardName: { flex: 1, color: t.colors.onAccent },
  boardMe: { color: t.colors.warning, fontWeight: '800' as const },
  light: { color: t.colors.onAccent },
  center: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const, paddingHorizontal: t.spacing.lg },
  pill: { alignItems: 'center' as const, gap: 2, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.lg, backgroundColor: t.colors.overlay },
  cueText: { color: t.colors.warning, fontSize: 22, lineHeight: 26, fontWeight: '900' as const, letterSpacing: 1, textAlign: 'center' as const },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  speedRow: { alignItems: 'center' as const },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  centerCol: { alignItems: 'center' as const, gap: t.spacing.md },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.xl, gap: t.spacing.md },
});

type Submit = { state: 'idle' } | { state: 'sending' } | { state: 'verified'; timeMs: number; driftScore: number } | { state: 'failed'; message: string };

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

  // The car: the one last chosen in practice (stored on this phone), fixed for the whole race once it is read.
  const [rawPrefs, , prefsLoaded] = useRacingPrefs(DEFAULT_RACING_PREFS);
  const prefs = sanitizeRacingPrefs(rawPrefs);
  const setupRef = useRef<RaceSetup | null>(null);
  if (prefsLoaded && mine && !setupRef.current) {
    setupRef.current = { settings: raceSettingsOf(view.settings), vehicleId: prefs.vehicleId, paint: prefs.paint };
  }
  const setup = setupRef.current;

  const stage = useRef<RacingStageHandle>(null);
  const held = useRef<HeldControls>({ ...NO_CONTROLS });
  const sensitivity = useRef<SteerSensitivity>(prefs.sensitivity);
  sensitivity.current = prefs.sensitivity;
  const [status, setStatus] = useState<StageStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hud, setHud] = useState<RacingHudFrame | null>(null);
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
  const channel = useRef<{ send(p: ReturnType<typeof encodeGhost>): void; close(): void } | null>(null);
  const othersRef = useRef(others);
  othersRef.current = others;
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
      track.add(packet.pose, packet.vehicleId, packet.paint, packet.status);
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
      slot: mine.slot,
      raceClock,
      ghosts: (raceTime: number) => ghostCars(tracks.current, raceTime),
      onPose: (pose: GhostPose, finished: boolean) => {
        const s = setupRef.current;
        if (!s) return;
        channel.current?.send(encodeGhost(me, s.vehicleId, s.paint, stopped.current ? 'out' : finished ? 'finished' : 'driving', pose));
      },
      place: (distance: number, finished: boolean, ghosts: readonly GhostCar[]) => ({ position: livePlace(distance, finished, ghosts), total: others.length + 1 }),
      stopped,
    };
    // The slot never changes during a race; `others` only changes when someone leaves.
  }, [mine?.slot, me, raceClock, others.length]);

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
      void send();
    },
    [send],
  );

  const onHud = useCallback((f: RacingHudFrame) => {
    setHud(f);
    setNow(Date.now());
  }, []);
  const onStatus = useCallback((s: StageStatus, e: string | null) => {
    setStatus(s);
    setError(e);
  }, []);

  // The race clock may not pass the cut (10 minutes, or one minute after the first finisher).
  useEffect(() => {
    if (hud && hud.phase === 'racing' && !crossed && !timeUp && hud.time * 1000 > view.cutMs) setTimeUp(true);
  }, [hud, crossed, timeUp, view.cutMs]);

  useEffect(() => {
    if (out) Object.assign(held.current, NO_CONTROLS);
  }, [out]);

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

  const drift = view.settings.mode === 'drift';
  const remaining = view.cutMs < view.limitMs && second !== null ? Math.max(0, view.cutMs - second * 1000) : null;
  const mapSize = Math.round(Math.min(124, Math.min(width, height) * 0.3));
  const carName = td(`games.racing.cars.${setup?.vehicleId ?? prefs.vehicleId}.name`);
  const verifiedTime = submit.state === 'verified' ? submit.timeMs : mine?.status === 'finished' ? mine.timeMs : null;
  const verifiedDrift = submit.state === 'verified' ? submit.driftScore : (mine?.driftScore ?? 0);

  return (
    <GestureHandlerRootView style={styles.root}>
      {setup && online ? (
        <RacingStage
          ref={stage}
          setup={setup}
          online={online}
          quality={prefs.quality}
          held={held}
          sensitivity={sensitivity}
          onHud={onHud}
          onFinish={onFinish}
          onStatus={onStatus}
          attempt={attempt}
        />
      ) : null}

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable style={styles.round} onPress={() => onLeave?.()} accessibilityRole="button" accessibilityLabel={t('games.racingRoom.race.leave')}>
          <Icon name="close" size={22} color={colors.onAccent} />
        </Pressable>
        {hud && status === 'ready' ? <HudTop frame={hud} /> : <View />}
        <View style={styles.side} pointerEvents="none">
          {hud && status === 'ready' && setup ? <HudMap frame={hud} trackId={setup.settings.trackId} size={mapSize} /> : <View style={{ width: 44 }} />}
        </View>
      </View>

      <View style={[styles.leftCol, { top: insets.top + 108 }]} pointerEvents="box-none">
        <View style={styles.board} pointerEvents="none">
          {racingStandings(view.runs, view.settings.mode).map((r) => {
            const name = r.userId === me ? t('games.racingRoom.race.you') : personName(byId.get(r.userId));
            const right = r.status === 'finished' && r.timeMs !== null ? (drift ? formatNumber(r.driftScore ?? 0) : formatLapTime(r.timeMs)) : DRIVER_STATUS_LABEL[r.status];
            return (
              <View key={r.userId} style={styles.boardRow}>
                <Text variant="caption" style={[styles.boardName, r.userId === me && styles.boardMe]} numberOfLines={1}>{name}</Text>
                <Text variant="caption" style={[styles.light, r.userId === me && styles.boardMe]}>{right}</Text>
              </View>
            );
          })}
          {remaining !== null && mine?.status === 'racing' && !crossed && !out ? (
            <Text variant="captionStrong" style={styles.boardMe}>{t('games.racingRoom.race.left', { time: formatLapTime(remaining) })}</Text>
          ) : null}
        </View>
        {driving ? <Button label={t('games.racingRoom.race.giveUp')} variant="ghost" compact onPress={giveUp} /> : null}
      </View>

      {status === 'ready' && beforeLights && !out ? (
        <View style={[styles.center, { top: insets.top + Math.min(220, height * 0.26) }]} pointerEvents="none">
          <View style={styles.pill}>
            <Text style={styles.cueText}>{t('games.racingRoom.race.waiting')}</Text>
            <Text variant="caption" style={styles.light}>{t('games.racingRoom.race.car', { car: carName })}</Text>
            <Text variant="caption" style={styles.light}>{t('games.racingRoom.race.ghosts')}</Text>
          </View>
        </View>
      ) : null}

      {hud && status === 'ready' && !crossed && !out ? <HudCenter frame={hud} top={insets.top + Math.min(220, height * 0.26)} now={now} /> : null}

      {status === 'ready' && !crossed && !out ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
          {hud ? (
            <View style={styles.speedRow} pointerEvents="none">
              <HudSpeed frame={hud} showDrift={drift} />
            </View>
          ) : null}
          <RacingControls held={held} />
        </View>
      ) : null}

      {status === 'loading' || !setup ? (
        <View style={styles.scrim}>
          <View style={styles.centerCol}>
            <Icon name="car-sport-outline" size={40} color={colors.onAccent} />
            <Text variant="bodyStrong" style={styles.light}>{t('games.racing.loading')}</Text>
            <Text variant="caption" style={styles.light}>{t('games.racingRoom.race.carHint')}</Text>
          </View>
        </View>
      ) : null}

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
    </GestureHandlerRootView>
  );
}
