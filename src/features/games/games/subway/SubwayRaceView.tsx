import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { countdownCue, formatRaceTime, raceSecond, standings, subwayView } from '../../engine/subway';
import { RIDER_STATUS_LABEL, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import { gamesService } from '../../services';
import { RaceStage, type RaceFrame, type RaceStageHandle } from '../../solo/subway/components/RaceStage';
import { NO_BUTTONS, SubwayControls, type HeldButtons } from '../../solo/subway/components/SubwayControls';
import type { GameStatus } from '../../solo/subway/components/SubwayGame';
import { useKeyboardControls } from '../../solo/subway/components/useKeyboardControls';
import { GhostTrack, decodePacket, encodePacket, ghostDelay, ghostInterval } from '../../solo/subway/engine/ghost';
import type { OtherRider } from '../../solo/subway/rendering/view';
import { CUE_LABEL } from '../../solo/subway/labels';
import type { GameViewProps } from '../types';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  hud: { alignItems: 'center' as const, gap: 2, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.lg, backgroundColor: t.colors.overlay },
  light: { color: t.colors.onAccent },
  time: { color: t.colors.onAccent, fontSize: 30, lineHeight: 34, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] },
  board: { position: 'absolute' as const, left: t.spacing.md, maxWidth: 220, padding: t.spacing.sm, gap: 2, borderRadius: t.radius.md, backgroundColor: t.colors.overlay },
  boardRow: { flexDirection: 'row' as const, gap: t.spacing.xs, alignItems: 'center' as const },
  boardName: { flex: 1, color: t.colors.onAccent },
  boardMe: { color: t.colors.warning, fontWeight: '800' as const },
  center: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  big: { color: t.colors.onAccent, fontSize: 96, lineHeight: 104, fontWeight: '900' as const },
  bigGo: { color: t.colors.success, fontSize: 72, lineHeight: 80, fontWeight: '900' as const, letterSpacing: 2 },
  pill: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay },
  cueText: { color: t.colors.warning, fontSize: 24, lineHeight: 28, fontWeight: '900' as const, letterSpacing: 1 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.xl, gap: t.spacing.md },
  giveUp: { position: 'absolute' as const, right: t.spacing.md },
});

type Submit = { state: 'idle' } | { state: 'sending' } | { state: 'verified'; timeMs: number } | { state: 'failed'; message: string };

/**
 * A Subway race in a game room, full screen. The server starts it (countdown deadline), keeps every rider's status and decides
 * the places from verified times. This phone rides, shows the others as ghosts, and sends its input tape when it crosses the line.
 */
export function SubwayRaceView({ snapshot, session, me, playing, offset, act, onLeave }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useNoSwipeBack();

  const view = subwayView(session.view);
  const riders = useMemo(() => session.players.map((p) => p.id), [session.players]);
  const others = useMemo(() => riders.filter((id) => id !== me), [riders, me]);
  const mine = view.runs.find((r) => r.userId === me);
  const byId = useMemo(() => new Map(session.players.map((p) => [p.id, p])), [session.players]);

  const stage = useRef<RaceStageHandle>(null);
  const held = useRef<HeldButtons>({ ...NO_BUTTONS });
  const [status, setStatus] = useState<GameStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<RaceFrame>({ phase: 'riding', started: false, time: 0, kmh: 0, lap: 1, cue: null, attempt: 1 });
  const [submit, setSubmit] = useState<Submit>({ state: 'idle' });
  const [timeUp, setTimeUp] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const tape = useRef<number[][] | null>(null);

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
      if (mineNow && (mineNow.poses.length || mineNow.status !== 'riding')) channel.send(encodePacket(me, mineNow.status, mineNow.poses));
    }, ghostInterval(n));
    return () => {
      clearInterval(id);
      channel.close();
    };
  }, [me, roomId, others, n, raceClock]);

  // The tape goes to the verifier; a network failure is retried a few times, a refusal is shown.
  const send = useCallback(async () => {
    if (!tape.current || !roomId) return;
    setSubmit({ state: 'sending' });
    for (let i = 0; i < 3; i++) {
      const r = await gamesService.submitSubway({ mode: 'race', roomId, tape: tape.current });
      if (r.ok) {
        setSubmit({ state: 'verified', timeMs: r.value.timeMs });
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
    (finished: number[][]) => {
      tape.current = finished;
      void send();
    },
    [send],
  );

  // The race clock may not pass the cut (3 minutes, or one minute after the first finisher).
  const out = timeUp || frame.phase === 'out' || mine?.status === 'dnf';
  useEffect(() => {
    if (frame.started && frame.phase !== 'finished' && !timeUp && frame.time * 1000 > view.cutMs) {
      stage.current?.stop();
      setTimeUp(true);
    }
  }, [frame, view.cutMs, timeUp]);

  useEffect(() => {
    Object.assign(held.current, NO_BUTTONS);
  }, [frame.phase]);

  const riding = playing && frame.started && frame.phase === 'riding' && !out && mine?.status === 'racing';
  useKeyboardControls(held, () => stage.current?.jump(), () => stage.current?.flip(), riding);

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
      <RaceStage
        ref={stage}
        held={held}
        raceClock={raceClock}
        others={othersNow}
        onFrame={setFrame}
        onStatus={(s, e) => {
          setStatus(s);
          setError(e ?? null);
        }}
        onFinish={onFinish}
        onOut={() => undefined}
        attempt={attempt}
      />

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable style={styles.round} onPress={() => onLeave?.()} accessibilityRole="button" accessibilityLabel={t('games.subway.race.leave')}>
          <Icon name="close" size={22} color={colors.onAccent} />
        </Pressable>
        <View style={styles.hud} pointerEvents="none">
          <Text variant="caption" style={styles.light}>{t('games.solo.subway.hud.lap', { lap: frame.lap })}</Text>
          <Text style={styles.time}>{seconds(frame.time * 1000)}</Text>
          <Text variant="caption" style={styles.light}>
            {frame.attempt > 1 ? t('games.subway.race.attempt', { count: frame.attempt }) : t('games.solo.subway.hud.speed', { speed: formatNumber(frame.kmh) })}
          </Text>
        </View>
        <View style={{ width: 44 }} />
      </View>

      <View style={[styles.board, { top: insets.top + 64 }]} pointerEvents="none">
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
        <View style={[styles.center, { top: insets.top + 140 }]} pointerEvents="none">
          {cue === 'ready' ? (
            <View style={styles.pill}><Text style={styles.cueText}>{t('games.subway.race.ready')}</Text></View>
          ) : cue === 'go' ? (
            <Text style={styles.bigGo}>{t('games.subway.race.go')}</Text>
          ) : (
            <Text style={styles.big}>{cue}</Text>
          )}
        </View>
      ) : null}

      {riding && frame.cue ? (
        <View style={[styles.center, { top: insets.top + 150 }]} pointerEvents="none">
          <View style={styles.pill}><Text style={styles.cueText}>{CUE_LABEL[frame.cue]}</Text></View>
        </View>
      ) : null}

      {frame.phase === 'down' && !out ? (
        <View style={[styles.center, { top: insets.top + 150 }]} pointerEvents="none">
          <View style={styles.pill}><Text style={styles.cueText}>{t('games.subway.race.down')}</Text></View>
        </View>
      ) : null}

      {riding ? (
        <>
          <View style={[styles.giveUp, { top: insets.top + 64 }]}>
            <Button label={t('games.subway.race.giveUp')} variant="ghost" compact onPress={giveUp} />
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
            <SubwayControls held={held} onJump={() => stage.current?.jump()} onFlip={() => stage.current?.flip()} />
          </View>
        </>
      ) : null}

      {status === 'loading' ? (
        <View style={styles.scrim}>
          <Icon name="train-outline" size={40} color={colors.onAccent} />
          <Text variant="bodyStrong" style={styles.light}>{t('games.solo.subway.loading')}</Text>
        </View>
      ) : null}

      {status === 'error' ? (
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
    </GestureHandlerRootView>
  );
}
