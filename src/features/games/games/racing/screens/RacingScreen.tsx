import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { useOwnedRewardItems } from '@/features/rewards';
import { paintUnlocked, usableVehicle, vehicleUnlocked } from '@/features/rewards/public';
import { ShopEntry } from '../../../shop/ShopEntry';
import { Button, Chip, Icon, ListGroup, ListRow, NavBar, ProgressBar, SectionHeader, Sheet, Text } from '@/shared/components';

import { CoverHero } from '../../../components/Covers';
import { useRacingLeaderboard } from '../../../hooks/gameQueries';
import { personName } from '../../../labels';
import { formatClock } from '../../../engine/sync';
import { racingBoardKey } from '../room';

import { bestKey, formatLapTime } from '../engine/best';
import { LAP_OPTIONS } from '../engine/config';
import { NO_CONTROLS, type HeldControls, type SteerSensitivity } from '../engine/input';
import { RACE_MODES, getMode } from '../engine/modes';
import { QUALITY_CHOICES } from '../engine/quality';
import { CAMERA_MODES } from '../rendering/chaseCamera';
import { RESOLUTIONS } from '../../../kit/options';
import { DEFAULT_SETTINGS, type RaceResult } from '../engine/race';
import { TRACKS } from '../engine/tracks';
import { VEHICLES, getVehicle, statBars } from '../engine/vehicles';
import { RIVAL_LEVELS } from '../engine/rivals';
import { TRACK_PICTURES } from '../pictures';
import { DriveOptions } from '../components/DriveOptions';
import { CarPicture } from '../components/CarPicture';
import { PaintPicker } from '../components/PaintPicker';
import { RacingControls } from '../components/RacingControls';
import { setRacingHud } from '../hudStore';
import { HudCenter, HudMap, HudSpeed, HudTop, hudLayout } from '../components/RacingHud';
import { RacingLoading } from '../components/RacingLoading';
import { RacingStage, type RaceSetup, type RacingStageHandle, type StageStatus } from '../components/RacingStage';
import { CameraToggle } from '../components/CameraToggle';
import { OrientationToggle } from '../components/OrientationToggle';
import { useRaceOrientation } from '../components/orientation';
import { useRacingKeyboard } from '../components/useRacingKeyboard';
import { DEFAULT_RACING_PREFS, sanitizeRacingPrefs, useRacingBests, useRacingPrefs } from '../store';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  menuTop: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  menu: { paddingHorizontal: t.layout.screenPadding, gap: 12, paddingBottom: 20 },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  row: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  track: { width: 168, height: 104, borderRadius: t.radius.buttonSmall, overflow: 'hidden' as const, borderWidth: 3, borderColor: 'transparent', backgroundColor: t.colors.surface },
  trackPicture: { position: 'absolute' as const, left: 0, top: 0, width: '100%' as const, height: '100%' as const },
  trackName: { position: 'absolute' as const, left: 6, bottom: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: t.colors.background },
  car: { width: 168, height: 122, borderRadius: t.radius.buttonSmall, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 4, padding: 8, backgroundColor: t.colors.surface },
  carOn: { backgroundColor: t.colors.primary },
  lock: { position: 'absolute' as const, right: 12, top: 12 },
  carName: { fontSize: 13, lineHeight: 17, textAlign: 'center' as const },
  footer: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: t.layout.screenPadding, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.colors.border },
  sheet: { gap: t.spacing.lg, paddingBottom: 8 },
  section: { gap: t.spacing.sm },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  statRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  statLabel: { width: 110 },
  statBar: { flex: 1 },
  note: { padding: t.spacing.md, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceSecondary, gap: t.spacing.xs },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  side: { gap: t.spacing.sm, alignItems: 'flex-end' as const },
  buttons: { flexDirection: 'row' as const, gap: t.spacing.sm },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  gauge: { position: 'absolute' as const, alignItems: 'center' as const },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, backgroundColor: t.colors.overlay },
  card: { width: '100%' as const, maxWidth: 460, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  cardBody: { padding: t.spacing.xl, gap: t.spacing.md },
  /** On its side a card is low and wide: two columns, the buttons always in sight. */
  cardWide: { maxWidth: 680 },
  columns: { flexDirection: 'row' as const, gap: t.spacing.xl },
  cardGap: { gap: t.spacing.md },
  column: { flex: 1, gap: t.spacing.md },
  resultTitle: { fontSize: 28, lineHeight: 32, ...displayText(t), letterSpacing: 1 },
  kv: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  badge: { alignSelf: 'flex-start' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.pill, backgroundColor: t.colors.primarySoft },
});

const TRACK_ORDER = ['coastal_highway', 'city_night', 'mountain_pass', 'neo_city', 'canyon_rise', 'desert_mirage'] as const;
const clock = (ms: number) => formatClock(ms / 1000).padStart(5, '0');

/**
 * SocialHub Racing, practice: choose a circuit, car, paint, laps and mode, then race the computer's drivers or the clock alone
 * (races with real people are played in rooms, docs/RACING-GAME.md). Full screen while driving; closes with its X only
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

  const [rawPrefs, setPrefs] = useRacingPrefs(DEFAULT_RACING_PREFS);
  const prefs = sanitizeRacingPrefs(rawPrefs);
  // Reward paints (phase 6) only once unlocked on the server; a stored one that is not (any more) falls back to the car's colour.
  const { owned } = useOwnedRewardItems();
  const paint = paintUnlocked(prefs.paint, owned) ? prefs.paint : 0;
  // Cars are items too (phase 8): the starters are always open, the others once earned or bought; a stored locked car falls back to an owned one.
  const vehicleId = usableVehicle(prefs.vehicleId, owned);
  const [lockedCar, setLockedCar] = useState<string | null>(null);
  const { table, record } = useRacingBests();
  const [setup, setSetup] = useState<RaceSetup | null>(null);
  // Landscape while racing (phase 7): the 3D view is built once the phone has turned.
  const orientReady = useRaceOrientation(setup !== null, prefs.landscape);
  const [status, setStatus] = useState<StageStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<RaceResult[] | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [paused, setPausedState] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const board = useRacingLeaderboard(racingBoardKey({ track: prefs.trackId, laps: prefs.laps, mode: prefs.mode }), 'all');
  const stage = useRef<RacingStageHandle>(null);
  const held = useRef<HeldControls>({ ...NO_CONTROLS });
  const sensitivity = useRef<SteerSensitivity>(prefs.sensitivity);
  sensitivity.current = prefs.sensitivity;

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

  useEffect(() => () => setRacingHud(null), []);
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
      const mine = r.find((x) => x.id === 'me');
      if (s && mine) setNewBest(record(bestKey(s.settings.trackId, s.settings.laps, s.settings.mode), mine));
    },
    [record],
  );

  const start = () => {
    setResults(null);
    setNewBest(false);
    setRacingHud(null);
    setPausedState(false);
    Object.assign(held.current, NO_CONTROLS);
    setSetup({ settings: { ...DEFAULT_SETTINGS, trackId: prefs.trackId, laps: prefs.laps, mode: getMode(prefs.mode).id, finishWindowSeconds: 600 }, vehicleId, paint, rivals: prefs.mode === 'drift' ? 'off' : prefs.rivals });
    setStatus('loading');
    setLoaded(0);
  };
  const again = () => {
    setResults(null);
    setNewBest(false);
    setRacingHud(null);
    setPaused(false);
    stage.current?.restart();
  };
  const toMenu = () => {
    setSetup(null);
    setResults(null);
    setRacingHud(null);
    setPausedState(false);
  };
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.dismissTo(ROUTES.games);
  };

  // ---------------- Setup menu ----------------
  if (!setup) {
    const spec = getVehicle(vehicleId);
    const bars = statBars(spec);
    const best = table[bestKey(prefs.trackId, prefs.laps, prefs.mode)];
    const top = board.data?.entries[0];
    const record_ = top ? `${personName(top.user)} · ${clock(top.timeMs)}` : best ? clock(best.timeMs) : t('games.racing.noBest');
    return (
      <View style={styles.root}>
        <View style={[styles.menuTop, { paddingTop: insets.top }]}>
          <NavBar onBack={close} />
        </View>
        <ScrollView contentContainerStyle={styles.menu} showsVerticalScrollIndicator={false}>
          <CoverHero gameId="racing" title={t('games.home.tileRacing')} subtitle={t('games.racing.lead')} />
          <SectionHeader flush title={t('games.racing.track')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row}>
            {TRACK_ORDER.map((id) => TRACKS.find((d) => d.id === id)!).map((d) => (
              <Pressable key={d.id} accessibilityRole="button" accessibilityState={{ selected: prefs.trackId === d.id }} accessibilityLabel={td(`games.racing.tracks.${d.id}.name`)} onPress={() => setPrefs({ trackId: d.id })} style={[styles.track, prefs.trackId === d.id && { borderColor: colors.primary }]}>
                <Image source={TRACK_PICTURES[d.id]} style={styles.trackPicture} resizeMode="cover" />
                <View style={[styles.trackName, prefs.trackId === d.id && { backgroundColor: colors.primary }]}>
                  <Text variant="captionStrong" tone={prefs.trackId === d.id ? 'onPrimary' : 'primary'} numberOfLines={1}>{td(`games.racing.tracksShort.${d.id}`)}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          <SectionHeader flush title={t('games.racing.car')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row}>
            {[...VEHICLES].sort((a, b) => Number(vehicleUnlocked(b.id, owned)) - Number(vehicleUnlocked(a.id, owned))).map((v) => {
              const open = vehicleUnlocked(v.id, owned);
              const on = vehicleId === v.id;
              return (
                <Pressable
                  key={v.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={td(`games.racing.cars.${v.id}.name`)}
                  onPress={() => {
                    if (open) {
                      setLockedCar(null);
                      setPrefs({ vehicleId: v.id });
                    } else setLockedCar(v.id);
                  }}
                  style={[styles.car, on && styles.carOn]}
                >
                  <CarPicture vehicleId={v.id} width={150} dimmed={!open} />
                  {open ? null : <View style={styles.lock}><Icon name="lock" size={16} color={colors.textSecondary} /></View>}
                  <Text variant="bodyStrong" tone={on ? 'onPrimary' : 'primary'} numberOfLines={1} style={styles.carName}>{td(`games.racing.cars.${v.id}.name`)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {lockedCar ? <Text variant="caption" tone="secondary">{t('games.racing.carLocked', { car: td(`games.racing.cars.${lockedCar}.name`) })}</Text> : null}
          {prefs.mode === 'drift' ? null : (
            <>
              <SectionHeader flush title={t('games.racing.rivals.title')} />
              <View style={styles.chips}>
                {RIVAL_LEVELS.map((r) => <Chip key={r} label={t(`games.racing.rivals.${r}`)} selected={prefs.rivals === r} onPress={() => setPrefs({ rivals: r })} />)}
              </View>
            </>
          )}
          <ListGroup>
            <ShopEntry gameId="racing" bare />
            <ListRow icon="trophy" title={t('games.racing.trackRecord')} subtitle={record_} onPress={() => router.push(ROUTES.racingLeaderboard({ track: prefs.trackId, laps: prefs.laps, mode: prefs.mode }))} />
            <ListRow icon="sliders" title={t('games.racing.moreSettings')} subtitle={`${t('games.racing.lapsValue', { count: prefs.laps })} · ${td(`games.racing.modes.${prefs.mode}.name`)}`} onPress={() => setShowOptions(true)} />
          </ListGroup>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <Button label={t('games.detail.shortCreate')} variant="secondary" flex onPress={() => router.push(ROUTES.gameNew('racing'))} />
          <Button label={t('games.racing.start')} icon="play" flex onPress={start} />
        </View>

        <Sheet visible={showOptions} title={t('games.racing.moreSettings')} onClose={() => setShowOptions(false)}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.sheet}>
            <View style={styles.section}>
              <Text variant="subheading">{td(`games.racing.cars.${spec.id}.name`)}</Text>
              <Text variant="caption" tone="secondary">{td(`games.racing.cars.${spec.id}.tagline`)}</Text>
              {(['speed', 'accel', 'handling', 'drift', 'nitro'] as const).map((k) => (
                <View key={k} style={styles.statRow}>
                  <Text variant="caption" style={styles.statLabel} numberOfLines={1}>{td(`games.racing.stats.${k}`)}</Text>
                  <View style={styles.statBar}>
                    <ProgressBar value={Math.min(1, Math.max(0.05, bars[k]))} />
                  </View>
                </View>
              ))}
              <Text variant="caption" tone="muted">{t('games.racing.credits')}</Text>
            </View>
            <View style={styles.section}>
              <Text variant="subheading">{t('games.racing.paint')}</Text>
              <PaintPicker spec={spec} selected={paint} owned={owned} onSelect={(i) => setPrefs({ paint: i })} />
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
              <Text variant="subheading">{t('games.racing.drive.title')}</Text>
              <DriveOptions prefs={prefs} onChange={setPrefs} />
            </View>
            <View style={styles.section}>
              <Text variant="subheading">{t('games.racing.orientation.label')}</Text>
              <View style={styles.chips}>
                <Chip label={t('games.racing.orientation.landscape')} selected={prefs.landscape} onPress={() => setPrefs({ landscape: true })} />
                <Chip label={t('games.racing.orientation.portrait')} selected={!prefs.landscape} onPress={() => setPrefs({ landscape: false })} />
              </View>
            </View>
            <View style={styles.section}>
              <Text variant="subheading">{t('games.racing.camera.label')}</Text>
              <View style={styles.chips}>
                {CAMERA_MODES.map((c) => (
                  <Chip key={c} label={t(`games.racing.camera.${c}`)} selected={prefs.camera === c} onPress={() => setPrefs({ camera: c })} />
                ))}
              </View>
            </View>
            <View style={styles.section}>
              <Text variant="subheading">{t('games.racing.quality')}</Text>
              <View style={styles.chips}>
                {QUALITY_CHOICES.map((q) => (
                  <Chip key={q} label={t(`arcade.kit.quality_${q}`)} selected={prefs.picture === q} onPress={() => setPrefs({ picture: q })} />
                ))}
              </View>
              <Text variant="caption" tone="secondary">{t('arcade.kit.qualityHint')}</Text>
            </View>
            <View style={styles.section}>
              <Text variant="subheading">{t('arcade.kit.resolution')}</Text>
              <View style={styles.chips}>
                {RESOLUTIONS.map((r) => (
                  <Chip key={r} label={r === 'auto' ? t('arcade.kit.quality_auto') : t('arcade.kit.percent', { value: r })} selected={prefs.resolution === r} onPress={() => setPrefs({ resolution: r })} />
                ))}
              </View>
            </View>
            <Text variant="caption" tone="muted">{t('games.racing.practiceNote')}</Text>
            <Text variant="caption" tone="muted">{t('games.racing.controls.hint')}</Text>
          </ScrollView>
        </Sheet>
      </View>
    );
  }

  // ---------------- Race ----------------
  const { landscape, mapSize, centerTop } = hudLayout(width, height, insets.top);
  const best = table[bestKey(setup.settings.trackId, setup.settings.laps, setup.settings.mode)];
  const mine = results?.find((r) => r.id === 'me') ?? null;
  return (
    <GestureHandlerRootView style={styles.root}>
      {orientReady ? (
        <RacingStage ref={stage} setup={setup} quality={prefs.picture} resolution={prefs.resolution} held={held} sensitivity={sensitivity} onHud={setRacingHud} onFinish={onFinish} onStatus={onStatus} onProgress={setLoaded} attempt={attempt} sound={prefs.sound} music={prefs.music} haptics={prefs.haptics} camera={prefs.camera} />
      ) : null}

      <View style={[styles.top, { top: insets.top + 8, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} pointerEvents="box-none">
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel={t('games.racing.close')}>
          <Icon name="close" size={22} color={colors.onAccent} />
        </Pressable>
        {status === 'ready' ? <HudTop /> : <View />}
        <View style={styles.side} pointerEvents="box-none">
          <View style={styles.buttons} pointerEvents="box-none">
            <OrientationToggle landscape={prefs.landscape} onChange={(landscape) => setPrefs({ landscape })} style={styles.round} />
            <CameraToggle mode={prefs.camera} onChange={(camera) => setPrefs({ camera })} style={styles.round} />
            <Pressable style={styles.round} onPress={() => setPaused(true)} accessibilityRole="button" accessibilityLabel={t('games.racing.pause.button')}>
              <Icon name="pause" size={20} color={colors.onAccent} />
            </Pressable>
          </View>
          {status === 'ready' ? <HudMap trackId={setup.settings.trackId} size={mapSize} /> : null}
        </View>
      </View>

      {status === 'ready' && !results ? <HudCenter top={centerTop} /> : null}

      {status === 'ready' && !paused && !results ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} pointerEvents="box-none">
          <View style={[styles.gauge, landscape ? { left: insets.left + 194, bottom: insets.bottom + 10 } : { left: insets.left + 28, bottom: insets.bottom + 104 }]} pointerEvents="none">
            <HudSpeed showDrift={setup.settings.mode === 'drift'} size={landscape ? (width < 740 ? 84 : 104) : 124} />
          </View>
          <RacingControls held={held} steering={prefs.steering} autoGas={prefs.autoGas} onNoTilt={() => setPrefs({ steering: 'slide' })} />
        </View>
      ) : null}

      {status === 'loading' ? <RacingLoading vehicleId={setup.vehicleId} trackId={setup.settings.trackId} progress={loaded} maxWidth={width} /> : null}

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
          <View style={[styles.card, landscape && styles.cardWide, { maxHeight: height - insets.top - insets.bottom - 24 }]}>
            <ScrollView contentContainerStyle={styles.cardBody}>
              <Text variant="subheading">{t('games.racing.pause.title')}</Text>
              <View style={landscape ? styles.columns : styles.cardGap}>
              <View style={landscape ? styles.column : styles.cardGap}>
              <Button label={t('games.racing.pause.resume')} icon="play" onPress={() => setPaused(false)} fullWidth />
              <Button label={t('games.racing.controls.respawn')} icon="return-up-back-outline" variant="secondary" onPress={() => { stage.current?.respawn(); setPaused(false); }} fullWidth />
              <Button label={t('games.racing.pause.restart')} icon="refresh" variant="secondary" onPress={again} fullWidth />
              <Button label={t('games.racing.pause.menu')} variant="ghost" onPress={toMenu} fullWidth />
              </View>
              <View style={landscape ? styles.column : styles.cardGap}>
                <DriveOptions prefs={prefs} onChange={setPrefs} />
              </View>
              </View>
            </ScrollView>
          </View>
        </View>
      ) : null}

      {results && mine ? (
        <View style={[styles.scrim, { paddingTop: insets.top + (landscape ? 12 : 40), paddingBottom: insets.bottom + (landscape ? 12 : 16) }]}>
          <View style={[styles.card, landscape && styles.cardWide, { maxHeight: height - insets.top - insets.bottom - (landscape ? 24 : 56) }]}>
            <ScrollView contentContainerStyle={styles.cardBody}>
              <View style={landscape ? styles.columns : styles.cardGap}>
              <View style={landscape ? styles.column : styles.cardGap}>
              <Text variant="captionStrong" tone="secondary">{td(`games.racing.tracks.${setup.settings.trackId}.name`)}</Text>
              <Text style={[styles.resultTitle, { color: colors.success }]}>{results.length > 1 ? t('games.racing.result.place', { place: mine.place, total: results.length }) : t('games.racing.result.title')}</Text>
              {results.length > 1 ? (
                <View style={styles.note}>
                  {results.map((r) => (
                    <View key={r.id} style={styles.kv}>
                      <Text variant={r.id === 'me' ? 'bodyStrong' : 'body'}>{`${formatNumber(r.place)}  ${r.id === 'me' ? t('games.racing.rivals.you') : td(`games.racing.rivals.name_${r.id.slice(5)}`)}`}</Text>
                      <Text variant={r.id === 'me' ? 'bodyStrong' : 'body'} tone="secondary">{r.timeMs === null ? t('games.racing.rivals.onTheWay') : formatLapTime(r.timeMs)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              </View>
              <View style={landscape ? styles.column : styles.cardGap}>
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
              {mine.driftScore > 0 ? (
                <View style={styles.kv}>
                  <Text variant="body" tone="secondary">{t('games.racing.result.driftScore')}</Text>
                  <Text variant="bodyStrong">{formatNumber(mine.driftScore)}</Text>
                </View>
              ) : null}
              {mine.lapMs.length > 1 && mine.lapMs.map((ms, i) => (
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
              <Button label={t('games.racing.result.again')} icon="refresh" onPress={again} fullWidth />
              <Button label={t('games.racing.result.menu')} variant="ghost" onPress={toMenu} fullWidth />
              </View>
              </View>
              <Text variant="caption" tone="muted">{t('games.racing.result.practiceOnly')}</Text>
            </ScrollView>
          </View>
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}
