import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { useMyCreatorAvatar } from '@/features/avatar';
import { GraphicsMenu, useWorldContext } from '@/features/world';
import { ActionMenu, Button, ErrorState, GlassSurface, LoadingState, SearchField, Sheet, Text } from '@/shared/components';
import { useScreenArea } from '@/shared/hooks';

import { BuildPanel } from '../components/editor/BuildPanel';
import { Catalogue } from '../components/editor/Catalogue';
import { DetailPanel } from '../components/editor/DetailPanel';
import { EditorSurface } from '../components/editor/EditorSurface';
import { LightPanel } from '../components/editor/LightPanel';
import { MaterialPanel } from '../components/editor/MaterialPanel';
import { MeasureLabels, type MeasureHandle, type PlacedLabel } from '../components/editor/MeasureLabels';
import { PanelCard, ToolHint, Toolbar } from '../components/editor/PanelCard';
import { SelectionBar } from '../components/editor/SelectionBar';
import { SaveState, TopBar } from '../components/editor/TopBar';
import { ViewControls } from '../components/editor/ViewControls';
import { WalkControls, type WalkHud } from '../components/editor/WalkControls';
import { WorldPanel } from '../components/editor/WorldPanel';
import { HomeSurface } from '../components/HomeSurface';
import { TemplateSheet } from '../components/TemplateSheet';
import { VersionsSheet } from '../components/VersionsSheet';
import { EditorController } from '../editor/controller';
import type { Panel } from '../editor/editorState';
import { FingerQueue, type Fingers } from '../editor/fingers';
import { withinReach, withState } from '../engine/live';
import { TEMPLATES } from '../engine/templates';
import { keepHomePhoto } from '../hooks/homePhoto';
import { useHomeSession } from '../hooks/useHomeSession';
import { Drawings } from '../rendering/drawings';
import type { HomeRenderer, HomeView } from '../rendering/homeRenderer';
import { Walker } from '../rendering/walker';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  center: { flex: 1, justifyContent: 'center' as const, padding: 24 },
  top: { position: 'absolute' as const },
  rail: { position: 'absolute' as const, gap: 10 },
  bottom: { position: 'absolute' as const, gap: 10 },
  notice: { alignSelf: 'center' as const, maxWidth: 360, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: t.colors.hud },
  noticeText: { color: t.colors.onHud, textAlign: 'center' as const },
  recovered: { padding: 14, gap: 10 },
});

const LABELS_MS = 30;
const HUD_MS = 150;
const WHOLE_UP: HomeView = { level: null, walls: 'up' };

/** The home builder: the house fills the screen, everything else floats over it as glass. */
export function HomeEditorScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height, onLayout } = useScreenArea();
  const { me } = useWorldContext();
  const avatar = useMyCreatorAvatar();
  const { service, session, view, ready, error, reload } = useHomeSession();
  const doc = view.history?.now ?? null;
  useNoSwipeBack();

  const [hands] = useState(() => ({ current: null as EditorController | null, of: null as typeof session | null }));
  if (doc && hands.of !== session) {
    hands.current = new EditorController(session);
    hands.of = session;
  }
  const control = hands.current;
  const none = useMemo(() => ({ subscribe: () => () => {}, get: () => null }), []);
  const state = useSyncExternalStore((control ?? none).subscribe, (control ?? none).get);

  const [notice, setNotice] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const [words, setWords] = useState('');
  const [sheet, setSheet] = useState<'none' | 'menu' | 'versions' | 'templates' | 'graphics'>('none');
  const labels = useRef<MeasureHandle>(null);
  const [walking, setWalking] = useState(false);
  const [used, setUsed] = useState<Record<string, boolean>>({});
  const [hud, setHud] = useState<WalkHud>({ near: null, seat: null, sitting: false });
  const walker = useRef<Walker | null>(null);
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // nobody comes here without a home: the hub offers the designs
  const empty = ready && !doc && !error;
  useEffect(() => {
    if (empty) router.replace(ROUTES.homes);
  }, [empty, router]);

  const wide = width >= 760;
  useEffect(() => {
    if (!control) return;
    control.rig.size(width, height);
    control.onNotice = (what) => setNotice({ needs_wall: t('homes.notice.needsWall'), no_fit: t('homes.notice.noFit'), full: t('homes.notice.full'), needs_level: t('homes.notice.needsLevel') }[what]);
  }, [control, width, height, t]);
  const chosen = !!state && (state.choice.ids.length > 0 || !!state.choice.room);
  // somebody who draws on a phone needs the whole screen; the panel comes back with "done"
  const drawing = !wide && !!state?.tool && state.tool.t !== 'paint';
  const panelOpen = !drawing && (!!state?.panel || (details && chosen));
  const panelHeight = Math.min(wide ? height - 230 : height * (state?.panel === 'furnish' && !(details && chosen) ? 0.47 : 0.42), 480);
  // the home moves up when a panel covers its lower half
  if (control) control.rig.cover = !wide && panelOpen && !walking ? panelHeight / height : 0;
  const framed = useRef<EditorController | null>(null);
  useEffect(() => {
    if (!control || framed.current === control) return;
    framed.current = control;
    control.rig.size(width, height);
    control.frame();
    control.rig.now = { ...control.rig.goal };
  }, [control, width, height]);
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(id);
  }, [notice]);
  // the last change goes out when the editor is left
  useEffect(
    () => () => {
      if (session.get().status === 'dirty') void session.save();
    },
    [session],
  );
  const choice = state?.choice;
  useEffect(() => {
    if (choice && !choice.ids.length && !choice.room) setDetails(false);
  }, [choice]);

  const live = useRef({ width, height, used, walking, at: 0, hudAt: 0, hud: '' });
  Object.assign(live.current, { width, height, used, walking });
  const drawings = useRef<Drawings | null>(null);
  const home = useRef<HomeRenderer | null>(null);
  const photo = useRef<(() => Promise<string | null>) | null>(null);
  const strollers = useMemo<Fingers>(
    () => ({
      begin: () => {},
      move: (_x, _y, dx, dy) => walker.current?.drag(dx, dy),
      end: () => {},
      cancel: () => {},
      tap: () => {},
      slide: () => {},
      zoom: (r) => walker.current?.pinch(r),
    }),
    [],
  );
  const [fingers] = useState(() => new FingerQueue(() => (walker.current ? strollers : hands.current)));
  const strolled = useRef<Walker | null>(null);
  const who = useRef({ id: me.userId, avatar: avatar.data?.config ?? null });
  who.current = { id: me.userId, avatar: avatar.data?.config ?? null };
  const shown = useMemo(() => (doc && walking ? withState(doc, used) : doc), [doc, walking, used]);
  const latest = useRef(shown);
  latest.current = shown;
  const onReady = useCallback((h: HomeRenderer, take: () => Promise<string | null>) => {
    home.current = h;
    photo.current = take;
    drawings.current = new Drawings();
    h.guests.add(drawings.current.group);
    // the picture began anew at another level: whoever walks, walks on
    if (live.current.walking && latest.current) walker.current = new Walker(h, latest.current, who.current.id, who.current.avatar, strolled.current);
  }, []);
  const onGone = useCallback(() => {
    strolled.current = walker.current;
    walker.current?.dispose();
    walker.current = null;
    drawings.current?.dispose();
    drawings.current = null;
    home.current = null;
    photo.current = null;
  }, []);

  // the picture asks the hands themselves: what a finger moves does not wait for this screen
  const source = useCallback(
    (now: number) => {
      const c = hands.current;
      return walker.current || !c?.doc ? null : { doc: c.doc, plans: c.plans, live: c.isLive(now) };
    },
    [hands],
  );
  const onFrame = useCallback(
    (h: HomeRenderer, now: number, dt: number): boolean => {
      const l = live.current;
      const c = hands.current;
      const d = drawings.current;
      if (!c || !d) return false;
      const w = walker.current;
      d.group.visible = !w;
      if (w) {
        fingers.flush();
        w.frame(h, l.used, now, dt, l.width > l.height, h.level.people);
        if (now - l.hudAt > HUD_MS && latest.current) {
          l.hudAt = now;
          const near = withinReach(latest.current, l.used, w.level, w.me.x, -w.me.z, w.sitting);
          const next: WalkHud = { near, seat: w.seat(), sitting: w.sitting };
          const key = `${near?.id}:${near?.on}:${next.seat?.id}:${next.sitting}`;
          if (key !== l.hud) {
            l.hud = key;
            setHud(next);
          }
        }
        return true;
      }
      fingers.flush();
      c.wallTop = (id, full) => h.wallTop(id, full);
      const moving = c.rig.step(dt);
      const { now: pose } = c.rig;
      const cam = h.camera;
      const eye = c.rig.eye();
      const { up, fwd } = c.rig.axes();
      cam.fov = pose.fov;
      cam.near = Math.max(0.08, pose.far * 0.02);
      cam.position.set(...eye);
      cam.up.set(...up);
      cam.lookAt(eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2]);
      cam.up.set(0, 1, 0);
      const { w: bw, h: bh } = h.drawn;
      const drawn = d.update(c.marks, cam, bw, bh, bw / l.width, h.plain ? 1 : 1.7 / (h.daylight.exposure * h.exposure));
      if (drawn) h.touch();
      if (now - l.at > LABELS_MS) {
        l.at = now;
        const next: PlacedLabel[] = [];
        for (const m of c.marks.labels) {
          const s = c.rig.spot(m.x, m.y, m.z);
          if (s && s.x > -40 && s.y > 60 && s.x < l.width + 40 && s.y < l.height - 60) next.push({ ...m, px: s.x, py: s.y });
        }
        labels.current?.show(next);
      }
      return moving;
    },
    [hands, fingers],
  );

  const closing = useRef(false);
  const close = useCallback(async () => {
    if (closing.current) return;
    closing.current = true;
    if (photo.current && home.current && home.current.progress() > 0.7) await keepHomePhoto(photo.current(), me.userId);
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.homes);
  }, [me.userId, router]);
  const leave = useCallback(() => void close(), [close]);
  const startWalk = useCallback(() => {
    const plan = latest.current;
    if (!home.current || !plan || !control) return;
    control.set({ tool: null, panel: null, choice: { ids: [], room: null } });
    setUsed({});
    home.current.camera.near = 0.08;
    walker.current = new Walker(home.current, plan, who.current.id, who.current.avatar);
    live.current.hud = '';
    setWalking(true);
  }, [control]);
  const openMenu = useCallback(() => setSheet('menu'), []);
  const undo = useCallback(() => {
    control?.letGo();
    session.undo();
    control?.refresh();
  }, [control, session]);
  const redo = useCallback(() => {
    control?.letGo();
    session.redo();
    control?.refresh();
  }, [control, session]);
  const pick = useCallback(
    (k: string) => {
      if (!control) return;
      control.place(k);
      // on a phone the panel would hide the piece that was just put down
      if (!wide) control.set({ panel: null });
    },
    [control, wide],
  );
  const showDetails = useCallback(() => setDetails((d) => !d), []);
  const setPanel = useCallback(
    (p: Panel | null) => {
      if (!control) return;
      setDetails(false);
      control.set({ panel: p, tool: p === 'material' && control.state.tool?.t === 'paint' ? control.state.tool : null });
    },
    [control],
  );
  const stopWalk = () => {
    walker.current?.dispose();
    walker.current = null;
    home.current?.setOpen(new Set());
    setWalking(false);
  };

  const whole = state?.whole ?? true;
  const level = state?.level ?? 0;
  const camera = state?.camera;
  const walls = state?.walls ?? 'auto';
  const hv = useMemo<HomeView>(
    () => (walking || whole ? WHOLE_UP : { level, walls: camera === 'top' ? 'down' : walls }),
    [walking, whole, level, camera, walls],
  );
  const ids = state?.choice.ids;
  const marks = useMemo(() => new Map((walking ? [] : (ids ?? [])).map((i) => [i, 1] as const)), [ids, walking]);

  if (!control || !state || !doc || !shown) {
    return (
      <View style={[styles.root, styles.center]} onLayout={onLayout}>
        {error ? <ErrorState message={error} onRetry={reload} /> : <LoadingState />}
        <Button variant="ghost" label={t('common.shared.close')} onPress={() => router.back()} />
      </View>
    );
  }
  const side = Math.max(insets.left, insets.right, 12);
  const panel = state.panel;
  const body = details && chosen ? (
    <DetailPanel hands={control} doc={doc} />
  ) : panel === 'build' ? (
    <BuildPanel hands={control} state={state} doc={doc} />
  ) : panel === 'material' ? (
    <MaterialPanel hands={control} state={state} doc={doc} />
  ) : panel === 'light' ? (
    <LightPanel hands={control} state={state} doc={doc} />
  ) : panel === 'world' ? (
    <WorldPanel hands={control} doc={doc} />
  ) : null;

  return (
    <GestureHandlerRootView style={styles.root} onLayout={onLayout}>
      <EditorSurface hands={fingers}>
        <HomeSurface doc={shown} source={source} view={hv} marks={marks} width={width} height={height} paused={!focused} onReady={onReady} onGone={onGone} onFrame={onFrame}>
          {walking ? null : <MeasureLabels ref={labels} />}
        </HomeSurface>
      </EditorSurface>

      {walking ? (
        <WalkControls
          hud={hud}
          onStick={(x, y) => walker.current && (walker.current.stick = { ...walker.current.stick, x, y })}
          onRun={(run) => walker.current && (walker.current.stick = { ...walker.current.stick, run })}
          onEyes={(eyes) => walker.current && (walker.current.eyes = eyes)}
          onSeat={(id) => (id ? walker.current?.sit(id) : walker.current?.stand())}
          onUse={(id, on) => setUsed((u) => ({ ...u, [id]: on }))}
          onClose={stopWalk}
        />
      ) : (
        <>
          <View style={[styles.top, { top: insets.top + 8, left: side, right: side }]} pointerEvents="box-none">
            <TopBar
              canUndo={view.history!.past.length > 0}
              canRedo={view.history!.future.length > 0}
              onUndo={undo}
              onRedo={redo}
              onClose={leave}
              onWalk={startWalk}
              onMenu={openMenu}
            />
            <SaveState status={view.status} phone={service.kind === 'phone'} />
          </View>
          <View style={[styles.rail, { right: side, top: insets.top + 78 }]} pointerEvents="box-none">
            <ViewControls hands={control} state={state} levels={doc.levels.length} />
          </View>
          <View
            style={[styles.bottom, wide ? { left: side, width: 392, bottom: insets.bottom + 12 } : { left: 10, right: 10, bottom: insets.bottom + 8 }]}
            pointerEvents="box-none"
          >
            {notice ? (
              <View style={styles.notice} accessibilityLiveRegion="assertive">
                <Text variant="caption" style={styles.noticeText}>
                  {notice}
                </Text>
              </View>
            ) : null}
            {view.recovered && view.status !== 'conflict' ? (
              <GlassSurface role="sheet" radius={24} floating contentStyle={styles.recovered}>
                <Text variant="caption">{t('homes.save.recovered')}</Text>
                <Button compact label={t('homes.save.recoveredOk')} onPress={() => void session.save()} />
              </GlassSurface>
            ) : null}
            {state.tool ? <ToolHint tool={state.tool} onDone={() => control.setTool(null)} /> : null}
            {drawing ? null : panel === 'furnish' && !(details && chosen) ? (
              <PanelCard height={panelHeight} title={t('homes.panel.furnish')} head={<SearchField value={words} onChangeText={setWords} placeholder={t('homes.furnish.search')} />} onClose={() => control.set({ panel: null })}>
                <Catalogue words={words} width={wide ? 392 : width - 20} onPick={pick} />
              </PanelCard>
            ) : body ? (
              <PanelCard maxHeight={panelHeight} title={details && chosen ? t('homes.editor.details') : t(`homes.panel.${panel!}`)} onClose={() => (details && chosen ? setDetails(false) : control.set({ panel: null }))} scroll>
                {body}
              </PanelCard>
            ) : null}
            {chosen && !drawing ? <SelectionBar hands={control} state={state} doc={doc} details={details} onDetails={showDetails} /> : null}
            <Toolbar panel={panel} onPanel={setPanel} />
          </View>
        </>
      )}

      <ActionMenu
        visible={sheet === 'menu'}
        title={view.info?.name || t('homes.hub.title')}
        onClose={() => setSheet('none')}
        actions={[
          { key: 'save', label: t('homes.save.now'), icon: 'save', onPress: () => void session.save() },
          ...(service.kind === 'server' ? [{ key: 'versions', label: t('homes.versions.title'), icon: 'clock' as const, onPress: () => setSheet('versions') }] : []),
          { key: 'design', label: t('homes.hub.otherDesign'), icon: 'home', onPress: () => setSheet('templates') },
          { key: 'graphics', label: t('multiplayer.quality.title'), icon: 'sliders', onPress: () => setSheet('graphics') },
          { key: 'hub', label: t('homes.hub.settings'), icon: 'gear', onPress: () => router.replace(ROUTES.homes) },
        ]}
      />
      <GraphicsMenu visible={sheet === 'graphics'} view="home" onClose={() => setSheet('none')} />
      <VersionsSheet visible={sheet === 'versions'} service={service} session={session} onClose={() => setSheet('none')} onOpen={(d) => swap(d)} />
      <TemplateSheet visible={sheet === 'templates'} onClose={() => setSheet('none')} onPick={(id) => swap(TEMPLATES.find((x) => x.id === id)!.make())} />
      <Sheet visible={view.status === 'conflict'} title={t('homes.save.conflict')} onClose={() => {}}>
        <Text>{t('homes.save.conflictText')}</Text>
        <Button label={t('homes.save.mine')} onPress={() => void session.resolve('mine').then(() => control.refresh())} />
        <Button variant="outline" label={t('homes.save.theirs')} onPress={() => void session.resolve('theirs').then(() => control.refresh())} />
      </Sheet>
    </GestureHandlerRootView>
  );

  /** Another whole plan: one step that undo takes back. */
  function swap(next: ReturnType<(typeof TEMPLATES)[number]['make']>) {
    session.change(next, null);
    session.settle();
    control!.goLevel(0, true);
    control!.frame();
  }
}
