import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Chip, Icon, ProgressBar, Text } from '@/shared/components';

import { bestKey, formatLapTime } from '../engine/best';
import { DEFAULT_LAPS, LAP_OPTIONS } from '../engine/config';
import { NO_CONTROLS, STEER_SENSITIVITY, type HeldControls, type SteerSensitivity } from '../engine/input';
import { RACE_MODES, getMode } from '../engine/modes';
import { QUALITY_LEVELS, type QualityLevel } from '../engine/quality';
import { DEFAULT_SETTINGS, type RaceResult } from '../engine/race';
import { DEFAULT_TRACK_ID, TRACKS, getTrackDef } from '../engine/tracks';
import { DEFAULT_VEHICLE_ID, PAINTS, VEHICLES, getVehicle, paintOf, statBars } from '../engine/vehicles';
import { RacingControls } from '../components/RacingControls';
import { HudCenter, HudMap, HudSpeed, HudTop } from '../components/RacingHud';
import { RacingStage, type RaceSetup, type RacingHudFrame, type RacingStageHandle, type StageStatus } from '../components/RacingStage';
import { useRacingKeyboard } from '../components/useRacingKeyboard';
import { useRacingBests, useRacingPrefs, type RacingPrefs } from '../store';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  menu: { padding: t.spacing.lg, gap: t.spacing.lg },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  headerText: { flex: 1, gap: 2 },
  section: { gap: t.spacing.sm },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  option: { padding: t.spacing.md, borderRadius: t.radius.md, borderWidth: 2, borderColor: t.colors.border, backgroundColor: t.colors.surface, gap: 4 },
  optionOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  statRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  statLabel: { width: 110 },
  statBar: { flex: 1 },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: t.colors.border },
  swatchOn: { borderColor: t.colors.primary, borderWidth: 3 },
  note: { padding: t.spacing.md, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceSecondary, gap: t.spacing.xs },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  side: { gap: t.spacing.sm, alignItems: 'flex-end' as const },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  speedRow: { alignItems: 'center' as const },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  card: { alignSelf: 'stretch' as const, maxWidth: 460, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  cardBody: { padding: t.spacing.xl, gap: t.spacing.md },
  resultTitle: { fontSize: 28, lineHeight: 32, fontWeight: '900' as const, letterSpacing: 1 },
  kv: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  badge: { alignSelf: 'flex-start' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.pill, backgroundColor: t.colors.primarySoft },
  centerCol: { alignItems: 'center' as const, gap: t.spacing.md },
  light: { color: t.colors.onAccent },
});

const DEFAULT_PREFS: RacingPrefs = { trackId: DEFAULT_TRACK_ID, vehicleId: DEFAULT_VEHICLE_ID, paint: 0, laps: DEFAULT_LAPS, mode: 'classic', quality: 'medium', sensitivity: 'medium' };
const SENSITIVITIES = Object.keys(STEER_SENSITIVITY) as SteerSensitivity[];

/** CSS colour of a paint for the swatches (paints are data in linear RGB; the display is sRGB). */
function paintCss(c: readonly [number, number, number]): string {
  const s = (v: number) => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2) * 255);
  return `rgb(${s(c[0])}, ${s(c[1])}, ${s(c[2])})`;
}

/** Stored choices from an older app version or a damaged value are mapped back to valid ones. */
function sanitize(p: RacingPrefs): RacingPrefs {
  return {
    trackId: getTrackDef(p.trackId).id,
    vehicleId: getVehicle(p.vehicleId).id,
    paint: Number.isInteger(p.paint) && p.paint >= 0 && p.paint < PAINTS.length ? p.paint : 0,
    laps: (LAP_OPTIONS as readonly number[]).includes(p.laps) ? p.laps : DEFAULT_LAPS,
    mode: getMode(p.mode).id,
    quality: QUALITY_LEVELS.includes(p.quality) ? p.quality : 'medium',
    sensitivity: SENSITIVITIES.includes(p.sensitivity) ? p.sensitivity : 'medium',
  };
}

/**
 * SocialHub Racing, practice: choose a circuit, car, paint, laps and mode, then race the clock alone (no other cars: online
 * races with real people come with the race server, docs/RACING-GAME.md). Full screen while driving; closes with its X only
 * (sideways swipes would steer, RULES.md C.5). Personal bests stay on this phone.
 */
export function RacingScreen() {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useNoSwipeBack();

  const [rawPrefs, setPrefs] = useRacingPrefs(DEFAULT_PREFS);
  const prefs = sanitize(rawPrefs);
  const { table, record } = useRacingBests();
  const [setup, setSetup] = useState<RaceSetup | null>(null);
  const [status, setStatus] = useState<StageStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hud, setHud] = useState<RacingHudFrame | null>(null);
  const [results, setResults] = useState<RaceResult[] | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [paused, setPausedState] = useState(false);
  const stage = useRef<RacingStageHandle>(null);
  const held = useRef<HeldControls>({ ...NO_CONTROLS });
  const sensitivity = useRef<SteerSensitivity>(prefs.sensitivity);
  sensitivity.current = prefs.sensitivity;
  const [now, setNow] = useState(0);

  const setPaused = useCallback((p: boolean) => {
    setPausedState(p);
    stage.current?.setPaused(p);
    if (p) Object.assign(held.current, NO_CONTROLS);
  }, []);

  // Leaving the app pauses the race (render and physics stop; nothing runs in the background).
  const racing = setup !== null && results === null;
  const racingRef = useRef(racing);
  racingRef.current = racing;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && racingRef.current) setPaused(true);
    });
    return () => sub.remove();
  }, [setPaused]);

  useRacingKeyboard(held, racing && !paused);

  const onHud = useCallback((f: RacingHudFrame) => {
    setHud(f);
    setNow(Date.now());
  }, []);
  const onStatus = useCallback((s: StageStatus, e: string | null) => {
    setStatus(s);
    setError(e);
  }, []);
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const onFinish = useCallback(
    (r: RaceResult[]) => {
      Object.assign(held.current, NO_CONTROLS);
      setResults(r);
      const s = setupRef.current;
      const mine = r[0];
      if (s && mine) setNewBest(record(bestKey(s.settings.trackId, s.settings.laps, s.settings.mode), mine));
    },
    [record],
  );

  const start = () => {
    setResults(null);
    setNewBest(false);
    setHud(null);
    setPausedState(false);
    Object.assign(held.current, NO_CONTROLS);
    setSetup({ settings: { ...DEFAULT_SETTINGS, trackId: prefs.trackId, laps: prefs.laps, mode: getMode(prefs.mode).id }, vehicleId: prefs.vehicleId, paint: prefs.paint });
    setStatus('loading');
  };
  const again = () => {
    setResults(null);
    setNewBest(false);
    setHud(null);
    setPaused(false);
    stage.current?.restart();
  };
  const toMenu = () => {
    setSetup(null);
    setResults(null);
    setHud(null);
    setPausedState(false);
  };
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.games);
  };

  // ---------------- Setup menu ----------------
  if (!setup) {
    const spec = getVehicle(prefs.vehicleId);
    const bars = statBars(spec);
    const best = table[bestKey(prefs.trackId, prefs.laps, prefs.mode)];
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={[styles.menu, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.header}>
            <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel={t('games.racing.close')}>
              <Icon name="close" size={22} color={colors.onAccent} />
            </Pressable>
            <View style={styles.headerText}>
              <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit>{t('games.racing.name')}</Text>
              <Text variant="caption" tone="secondary">{t('games.racing.practiceTitle')}</Text>
            </View>
          </View>
          <View style={styles.note}>
            <Text variant="caption" tone="secondary">{t('games.racing.practiceNote')}</Text>
            <Text variant="caption" tone="muted">{t('games.racing.multiplayerSoon')}</Text>
          </View>

          <View style={styles.section}>
            <Text variant="subheading">{t('games.racing.track')}</Text>
            {TRACKS.map((d) => (
              <Pressable key={d.id} onPress={() => setPrefs({ trackId: d.id })} accessibilityRole="button" accessibilityState={{ selected: prefs.trackId === d.id }} style={[styles.option, prefs.trackId === d.id && styles.optionOn]}>
                <Text variant="bodyStrong">{td(`games.racing.tracks.${d.id}.name`)}</Text>
                <Text variant="caption" tone="secondary">{td(`games.racing.tracks.${d.id}.tagline`)}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.section}>
            <Text variant="subheading">{t('games.racing.car')}</Text>
            <View style={styles.chips}>
              {VEHICLES.map((v) => (
                <Chip key={v.id} label={td(`games.racing.cars.${v.id}.name`)} selected={prefs.vehicleId === v.id} onPress={() => setPrefs({ vehicleId: v.id })} />
              ))}
            </View>
            <View style={[styles.option, styles.optionOn]}>
              <Text variant="bodyStrong">{td(`games.racing.cars.${spec.id}.name`)}</Text>
              <Text variant="caption" tone="secondary">{td(`games.racing.cars.${spec.id}.tagline`)}</Text>
              {(['speed', 'accel', 'handling', 'drift', 'nitro'] as const).map((k) => (
                <View key={k} style={styles.statRow}>
                  <Text variant="caption" style={styles.statLabel} numberOfLines={1}>{td(`games.racing.stats.${k}`)}</Text>
                  <View style={styles.statBar}>
                    <ProgressBar value={Math.min(1, Math.max(0.05, bars[k]))} />
                  </View>
                </View>
              ))}
            </View>
            <Text variant="caption" tone="muted">{t('games.racing.placeholderNote')}</Text>
          </View>

          <View style={styles.section}>
            <Text variant="subheading">{t('games.racing.paint')}</Text>
            <View style={styles.chips}>
              {PAINTS.map((_, i) => (
                <Pressable
                  key={i}
                  onPress={() => setPrefs({ paint: i })}
                  accessibilityRole="button"
                  accessibilityLabel={i === 0 ? t('games.racing.paintDefault') : t('games.racing.paint')}
                  accessibilityState={{ selected: prefs.paint === i }}
                  style={[styles.swatch, prefs.paint === i && styles.swatchOn, { backgroundColor: paintCss(paintOf(spec, i)) }]}
                />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text variant="subheading">{t('games.racing.laps')}</Text>
            <View style={styles.chips}>
              {LAP_OPTIONS.map((n) => (
                <Chip key={n} label={t('games.racing.lapsValue', { count: n })} selected={prefs.laps === n} onPress={() => setPrefs({ laps: n })} />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text variant="subheading">{t('games.racing.mode')}</Text>
            <View style={styles.chips}>
              {RACE_MODES.map((m) => (
                <Chip key={m.id} label={td(`games.racing.modes.${m.id}.name`)} selected={prefs.mode === m.id} onPress={() => setPrefs({ mode: m.id })} />
              ))}
            </View>
            <Text variant="caption" tone="secondary">{td(`games.racing.modes.${prefs.mode}.tagline`)}</Text>
          </View>

          <View style={styles.section}>
            <Text variant="subheading">{t('games.racing.quality')}</Text>
            <View style={styles.chips}>
              {QUALITY_LEVELS.map((q) => (
                <Chip key={q} label={td(`games.racing.qualityLevels.${q}`)} selected={prefs.quality === q} onPress={() => setPrefs({ quality: q as QualityLevel })} />
              ))}
            </View>
          </View>

          <Text variant="captionStrong" tone="secondary">{best ? t('games.racing.bestLabel', { time: formatLapTime(best.timeMs) }) : t('games.racing.noBest')}</Text>
          <Text variant="caption" tone="muted">{t('games.racing.controls.hint')}</Text>
          <Button label={t('games.racing.start')} icon="flag-outline" onPress={start} fullWidth />
        </ScrollView>
      </View>
    );
  }

  // ---------------- Race ----------------
  const mapSize = Math.round(Math.min(124, Math.min(width, height) * 0.3));
  const best = table[bestKey(setup.settings.trackId, setup.settings.laps, setup.settings.mode)];
  const mine = results?.[0] ?? null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <RacingStage ref={stage} setup={setup} quality={prefs.quality} held={held} sensitivity={sensitivity} onHud={onHud} onFinish={onFinish} onStatus={onStatus} attempt={attempt} />

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel={t('games.racing.close')}>
          <Icon name="close" size={22} color={colors.onAccent} />
        </Pressable>
        {hud && status === 'ready' ? <HudTop frame={hud} /> : <View />}
        <View style={styles.side} pointerEvents="box-none">
          <Pressable style={styles.round} onPress={() => setPaused(true)} accessibilityRole="button" accessibilityLabel={t('games.racing.pause.button')}>
            <Icon name="pause" size={20} color={colors.onAccent} />
          </Pressable>
          {hud && status === 'ready' ? <HudMap frame={hud} trackId={setup.settings.trackId} size={mapSize} /> : null}
        </View>
      </View>

      {hud && status === 'ready' && !results ? <HudCenter frame={hud} top={insets.top + Math.min(220, height * 0.26)} now={now} /> : null}

      {status === 'ready' && !paused && !results ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
          {hud ? (
            <View style={styles.speedRow} pointerEvents="none">
              <HudSpeed frame={hud} showDrift={setup.settings.mode === 'drift'} />
            </View>
          ) : null}
          <RacingControls held={held} />
        </View>
      ) : null}

      {status === 'loading' ? (
        <View style={styles.scrim}>
          <View style={styles.centerCol}>
            <Icon name="car-sport-outline" size={40} color={colors.onAccent} />
            <Text variant="bodyStrong" style={styles.light}>{t('games.racing.loading')}</Text>
          </View>
        </View>
      ) : null}

      {status === 'error' ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text variant="subheading">{t('games.racing.errorTitle')}</Text>
              <Text variant="body" tone="secondary">{t('games.racing.errorMessage')}</Text>
              {error ? <Text variant="caption" tone="muted" numberOfLines={3}>{error}</Text> : null}
              <Button label={t('games.racing.retry')} onPress={() => { setStatus('loading'); setAttempt((a) => a + 1); }} fullWidth />
              <Button label={t('games.racing.result.menu')} variant="ghost" onPress={toMenu} fullWidth />
            </View>
          </View>
        </View>
      ) : null}

      {paused && status === 'ready' && !results ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text variant="subheading">{t('games.racing.pause.title')}</Text>
              <Button label={t('games.racing.pause.resume')} icon="play" onPress={() => setPaused(false)} fullWidth />
              <Button label={t('games.racing.controls.respawn')} icon="return-up-back-outline" variant="secondary" onPress={() => { stage.current?.respawn(); setPaused(false); }} fullWidth />
              <Button label={t('games.racing.pause.restart')} icon="refresh" variant="secondary" onPress={again} fullWidth />
              <Text variant="captionStrong" tone="secondary">{t('games.racing.pause.sensitivity')}</Text>
              <View style={styles.chips}>
                {SENSITIVITIES.map((s) => (
                  <Chip key={s} label={td(`games.racing.pause.sensitivityLevels.${s}`)} selected={prefs.sensitivity === s} onPress={() => setPrefs({ sensitivity: s })} />
                ))}
              </View>
              <Button label={t('games.racing.pause.menu')} variant="ghost" onPress={toMenu} fullWidth />
            </View>
          </View>
        </View>
      ) : null}

      {results && mine ? (
        <View style={[styles.scrim, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 16 }]}>
          <View style={[styles.card, { maxHeight: height - insets.top - insets.bottom - 56 }]}>
            <ScrollView contentContainerStyle={styles.cardBody}>
              <Text variant="captionStrong" tone="secondary">{td(`games.racing.tracks.${setup.settings.trackId}.name`)}</Text>
              <Text style={[styles.resultTitle, { color: colors.success }]}>{t('games.racing.result.title')}</Text>
              <View style={styles.kv}>
                <Text variant="body" tone="secondary">{t('games.racing.result.time')}</Text>
                <Text variant="bodyStrong">{formatLapTime(mine.timeMs)}</Text>
              </View>
              <View style={styles.kv}>
                <Text variant="body" tone="secondary">{t('games.racing.result.bestLap')}</Text>
                <Text variant="bodyStrong">{formatLapTime(mine.bestLapMs)}</Text>
              </View>
              <View style={styles.kv}>
                <Text variant="body" tone="secondary">{t('games.racing.result.topSpeed')}</Text>
                <Text variant="bodyStrong">{t('games.racing.hud.kmhValue', { speed: formatNumber(mine.topSpeedKmh) })}</Text>
              </View>
              <View style={styles.kv}>
                <Text variant="body" tone="secondary">{t('games.racing.result.driftScore')}</Text>
                <Text variant="bodyStrong">{formatNumber(mine.driftScore)}</Text>
              </View>
              {mine.lapMs.map((ms, i) => (
                <View key={i} style={styles.kv}>
                  <Text variant="caption" tone="secondary">{t('games.racing.result.lapRow', { lap: i + 1 })}</Text>
                  <Text variant="caption">{formatLapTime(ms)}</Text>
                </View>
              ))}
              {newBest ? (
                <View style={styles.badge}>
                  <Text variant="captionStrong" tone="accent">{t('games.racing.result.newBest')}</Text>
                </View>
              ) : best ? (
                <Text variant="caption" tone="muted">{t('games.racing.result.best', { time: formatLapTime(best.timeMs) })}</Text>
              ) : null}
              <Text variant="caption" tone="muted">{t('games.racing.result.practiceOnly')}</Text>
              <Button label={t('games.racing.result.again')} icon="refresh" onPress={again} fullWidth />
              <Button label={t('games.racing.result.menu')} variant="ghost" onPress={toMenu} fullWidth />
            </ScrollView>
          </View>
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}
