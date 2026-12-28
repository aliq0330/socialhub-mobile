import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useTabBarSpace } from '@/core/navigation/useTabBarSpace';
import { useStyles, type Theme } from '@/core/theme';
import { useCommunityImages } from '@/features/communities';
import { KnockCard, useMyMini } from '@/features/homes';
import { MINI_FORMAT } from '@/features/homes/public';
import { useOpenVenueTypes } from '@/features/venues';
import { GraphicsMenu, useLiveVenues, useWorldContext, useWorldSessionStore } from '@/features/world';
import { Chip, GlassSurface, IconButton, Text } from '@/shared/components';

import { BuildingSheet } from '../components/BuildingSheet';
import { DealBanner } from '../components/DealBanner';
import { FoundSheet, type Founding } from '../components/FoundSheet';
import { HomeSheet } from '../components/HomeSheet';
import { MapSurface } from '../components/MapSurface';
import { MyLandSheet } from '../components/MyLandSheet';
import { PlotSheet } from '../components/PlotSheet';
import { VenueSheet } from '../components/VenueSheet';
import { MapCamera, type Look } from '../engine/camera';
import { letters, type MapFilter, type Sign } from '../engine/labels';
import { islandsOf, placePrice } from '../engine/land';
import { areaById, islandAt, islandSpot, plotAt, reachOf, VENUE_SPOTS, ZONES, type Plot } from '../engine/layout';
import { bestArea, looksOf, nearAreas, plotUnder, type Preview } from '../engine/plots';
import { useBuilding } from '../hooks/useBuilding';
import { useLand } from '../hooks/useLand';
import { areaName, buildingName, islandName } from '../names';
import { topOf } from '../rendering/homeModels';
import type { MapRenderer } from '../rendering/mapRenderer';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: t.layout.screenPadding, right: t.layout.screenPadding, gap: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  title: { paddingHorizontal: 16, height: 56, justifyContent: 'center' as const },
  hint: { position: 'absolute' as const, left: t.layout.screenPadding, right: t.layout.screenPadding + 62 },
  hintIn: { paddingHorizontal: 16, paddingVertical: 12 },
  tools: { position: 'absolute' as const, right: t.layout.screenPadding, gap: 10 },
});

/** The camera is kept while the graphics are given back: whoever comes back finds the map as it was. */
let lastLook: Look | null = null;

export function WorldMapScreen({ onList, onFail }: { onList: () => void; onFail: (reason: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const bar = useTabBarSpace();
  const still = useReducedMotion();
  const focused = useIsFocused();
  const types = useOpenVenueTypes();
  const live = useLiveVenues();
  const joined = useWorldSessionStore((s) => s.joined);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [filter, setFilter] = useState<MapFilter>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [graphics, setGraphics] = useState(false);
  const { me } = useWorldContext();
  const homesOn = useIsModuleAvailable('homes');
  const [near, setNear] = useState<string[]>([]);
  const land = useLand(near, focused);
  const now = land.land;
  const mine = now?.mine ?? null;
  const [tried, setTried] = useState<Preview | null>(null);
  const islands = islandsOf(now);
  const buildings = useMemo(() => new Map((now?.buildings ?? []).map((b) => [`${b.area}:${b.no}`, b])), [now]);
  const communitiesOn = useIsModuleAvailable('communities');
  const chatOn = useIsModuleAvailable('chat');
  const pictures = useCommunityImages((now?.buildings ?? []).map((b) => b.community?.avatarPath));
  /** Making a building of my plot: first the form, then until the map knows it. */
  const [founding, setFounding] = useState<'no' | 'form' | 'made'>('no');

  // the 3D view is given back a moment after the screen is left, so two of them never stand side by side for long
  const [mounted, setMounted] = useState(focused);
  useEffect(() => {
    if (focused) {
      setMounted(true);
      return;
    }
    const id = setTimeout(() => setMounted(false), 1500);
    return () => clearTimeout(id);
  }, [focused]);

  const [camera] = useState(() => new MapCamera(reachOf(islands), lastLook ?? { x: 10, z: -10, d: 960, yaw: 0.45 }));
  useEffect(() => camera.set({ still, reach: reachOf(islands) }), [camera, still, islands]);
  const greeted = useRef(lastLook !== null);
  useEffect(() => () => void (lastLook = camera.look), [camera]);

  // my home as it is now, sent once whenever it has changed, or when this version of the app can say more about it than the one that sent it
  const told = mine?.mini && typeof mine.mini === 'object' && 'f' in mine.mini ? mine.mini.f : null;
  const old = mine !== null && (land.kind === 'phone' || mine.homeVersion !== mine.miniVersion || told !== MINI_FORMAT);
  const mini = useMyMini(homesOn && focused && old && (land.kind === 'phone' || mine?.homeVersion !== null), land.kind === 'phone' ? null : (mine?.homeVersion ?? null));
  const sent = useRef('');
  const send = land.look.mutate;
  useEffect(() => {
    if (!mini || !mine || (mini.version === mine.miniVersion && told === MINI_FORMAT) || (land.kind === 'server' && mini.version !== mine.homeVersion)) return;
    const key = `${me.userId}:${mini.version}`;
    if (sent.current === key) return;
    sent.current = key;
    // the first time one's own home takes the place of the ready-made house; whoever wants another look afterwards chooses it
    send({ mini: { data: mini.mini, version: mini.version }, ...(told === null ? { style: 'own' as const } : null) }, { onError: () => void (sent.current = '') });
  }, [mini, mine, told, me.userId, land.kind, send]);
  // back from the home editor: what was changed there is on the map at once
  const wasHere = useRef(focused);
  const again = land.stale;
  useEffect(() => {
    if (focused && !wasHere.current) again();
    wasHere.current = focused;
  }, [focused, again]);
  const built = land.kind === 'phone' ? mine?.miniVersion != null : mine?.homeVersion != null;

  const names = useMemo(() => new Map(types.map((x) => [x.definition.id, x.definition.name])), [types]);
  const people = useMemo(() => Object.fromEntries(Object.entries(live).map(([id, v]) => [id, v.people])), [live]);
  const total = Object.values(people).reduce((a, b) => a + b, 0);

  const homes = land.homes;
  // what stands on every plot
  const parts = useMemo(
    () =>
      (now?.areas ?? []).map((a) => {
        const looks = looksOf(a, homes.get(a.id), mine, tried, now?.buildings);
        return { id: a.id, looks };
      }),
    [now, homes, mine, tried],
  );
  const signs = useMemo<Sign[]>(() => {
    const out: Sign[] = [];
    const states = new Map((now?.areas ?? []).map((a) => [a.id, a]));
    const areaNote = (id: string) => {
      const a = states.get(id);
      if (!a) return t('map.area.soon');
      const free = (areaById(id)?.plots.length ?? 0) - a.taken.length;
      return free > 0 ? t('map.area.free', { count: free }) : t('map.area.full');
    };
    for (const z of ZONES) {
      const count = z.venues.filter((id) => names.has(id)).length;
      if (count) out.push({ id: `z:${z.id}`, kind: 'zone', x: z.x, y: z.y, z: z.z, title: t(`map.zones.${z.id}`), note: t('multiplayer.worldDiscoverScreen.venueCount', { count }), wide: 0 });
    }
    for (let n = 1; n <= islands; n++) for (const a of islandAt(n).areas) out.push({ id: `a:${a.id}`, kind: 'area', x: a.x, y: a.y + 3, z: a.z, title: areaName(t, a), note: areaNote(a.id), wide: 0 });
    for (let n = 1; n <= islands; n++) {
      const is = islandAt(n);
      const open = is.areas.flatMap((a) => states.get(a.id) ?? []);
      const free = is.areas.reduce((s, a) => s + a.plots.length, 0) - open.reduce((s, a) => s + a.taken.length, 0);
      const note = open.length === 0 ? t('map.area.soon') : open.some((a) => a.fresh) ? t('map.island.new') : free > 0 ? t('map.area.free', { count: free }) : t('map.area.full');
      out.push({ id: `i:${n}`, kind: 'island', x: is.x - (n === 1 ? 46 : 0), y: 4, z: is.z + (n === 1 ? 112 : 0), title: islandName(t, n), note, wide: 0 });
    }
    for (const f of now?.friends ?? []) {
      const p = plotAt(f.area, f.no);
      if (p) out.push({ id: `f:${f.area}:${f.no}:${f.id}`, kind: 'friend', x: p.x, y: p.y + 5, z: p.z, title: f.name, picture: f.avatarUrl, person: f.id, wide: 0 });
    }
    const next = islandSpot(islands + 1);
    out.push({ id: 'soon', kind: 'soon', x: next.x, y: 4, z: next.z, title: islandName(t, islands + 1), note: t('map.island.soon'), wide: 0 });
    for (const v of VENUE_SPOTS) {
      const title = names.get(v.id);
      if (title) out.push({ id: `v:${v.id}`, kind: 'venue', x: v.x, y: v.top, z: v.z, title, note: String(people[v.id] ?? 0), wide: letters(title, 7.6) + 62 + (people[v.id] ? 28 : 0) });
    }
    for (const { id, looks } of parts) {
      const state = states.get(id)!;
      const known = new Map((homes.get(id) ?? []).map((h) => [h.no, h]));
      for (const p of areaById(id)?.plots ?? []) {
        const at = { id: `p:${id}:${p.no}`, x: p.x, z: p.z };
        const look = looks.get(p.no);
        if (mine?.area === id && mine.no === p.no) {
          const inside = known.get(p.no)?.people ?? 0;
          out.push({ ...at, kind: 'mine', y: p.y + (look && look.kind !== 'free' ? topOf(look.look) : 4), title: t('map.sign.mine'), note: String(inside), wide: letters(t('map.sign.mine'), 7.4) + 48 + (inside ? 26 : 0) });
        } else if (look?.kind === 'building') {
          const b = buildings.get(`${id}:${p.no}`);
          const inside = (homes.get(id) ?? []).reduce((n, h) => n + (h.no === p.no ? h.people : 0), 0);
          const picture = b?.community?.avatarPath ? (pictures[b.community.avatarPath] ?? null) : null;
          const name = b ? buildingName(t, b.name) : '';
          if (b) out.push({ ...at, kind: 'building', y: p.y + topOf(look.look), title: name, picture, note: String(inside), wide: Math.min(130, letters(name, 7)) + 44 + (inside ? 26 : 0) });
        } else if (look?.kind === 'free') {
          const price = placePrice(state, p.no);
          const title = price > 0 ? formatNumber(price) : t('map.sign.free');
          out.push({ ...at, kind: 'plot', y: p.y + 2.2, title, note: price > 0 ? 'coin' : undefined, wide: letters(title, 7) + (price > 0 ? 38 : 20) });
        } else {
          const h = known.get(p.no);
          if (h?.owner && look?.kind === 'house') out.push({ ...at, kind: 'home', y: p.y + topOf(look.look), title: h.owner.name, picture: h.owner.avatarUrl, person: h.owner.id, note: String(h.people), wide: Math.min(130, letters(h.owner.name, 7)) + 44 + (h.people ? 26 : 0) });
        }
      }
    }
    return out;
  }, [names, people, t, islands, now, parts, homes, mine, buildings, pictures]);

  // the houses go onto the map between two pictures
  const wanted = useRef(parts);
  wanted.current = parts;
  const worn = useRef<{ map: MapRenderer | null; parts: unknown }>({ map: null, parts: null });
  const landNow = useRef(now);
  landNow.current = now;
  const seen = useRef('');
  const dress = useCallback(
    (map: MapRenderer): boolean => {
      const close = nearAreas(landNow.current, camera.look);
      if (close.join() !== seen.current) {
        seen.current = close.join();
        setNear(close);
      }
      if (worn.current.map !== map) worn.current = { map, parts: null };
      if (worn.current.parts === wanted.current) return false;
      worn.current.parts = wanted.current;
      // the map itself finds out which houses have changed
      for (const p of wanted.current) {
        const area = areaById(p.id);
        if (area) map.setArea(area, p.looks);
      }
      return true;
    },
    [camera],
  );

  const venue = selected?.startsWith('v:') ? VENUE_SPOTS.find((v) => v.id === selected.slice(2)) : undefined;
  const plot = selected?.startsWith('p:') ? plotAt(selected.split(':')[1]!, Number(selected.split(':')[2])) : null;
  const isMine = !!plot && mine?.area === plot.area && mine.no === plot.no;
  const areaState = plot ? now?.areas.find((a) => a.id === plot.area) : undefined;
  const isFree = !!plot && !!areaState && !isMine && !areaState.taken.includes(plot.no);
  const building = plot ? (buildings.get(`${plot.area}:${plot.no}`) ?? null) : null;
  const actions = useBuilding(land, building?.id ?? null);
  const neighbour = plot && !isMine && !isFree && !building ? (homes.get(plot.area)?.find((h) => h.no === plot.no) ?? null) : null;
  const where = (p: { area: string; no: number } | null) => {
    const a = p && areaById(p.area);
    return a ? `${t('map.plot.title', { area: areaName(t, a), no: p.no })} · ${islandName(t, a.island)}` : '';
  };
  // the address keeps the building until its sheet is closed: it is found however late the map is read
  const { building: called } = useLocalSearchParams<{ building?: string }>();
  const forget = useCallback(() => {
    if (called) router.setParams({ building: undefined });
  }, [called]);
  const close = () => {
    forget();
    setSelected(null);
    setTried(null);
    setFounding('no');
    camera.raise(0);
  };
  // into a home, to a profile: no sheet may stay over the next screen
  useEffect(() => {
    if (focused) return;
    setSelected(null);
    setTried(null);
    setFounding('no');
    camera.raise(0);
    forget();
  }, [focused, camera, forget]);
  const { reset } = land.take;
  const openPlot = (p: Plot) => {
    reset();
    setFounding('no');
    // whoever comes for one place is not shown the whole world first
    greeted.current = true;
    setSelected(`p:${p.area}:${p.no}`);
    const tall = buildings.get(`${p.area}:${p.no}`);
    if (tall) {
      setTried(null);
      // looked at from its entrance, far enough for all its floors
      camera.fly({ x: p.x, z: p.z, d: camera.wide(58 + tall.floors * 4), yaw: p.ry + 0.42 }, 1000);
      camera.raise(0.26 - tall.floors * 0.009);
      return;
    }
    const free = !now?.areas.find((a) => a.id === p.area)?.taken.includes(p.no);
    // my house stands on the free plot already, to see how it would look
    setTried(free ? { area: p.area, no: p.no, style: mine?.style ?? (built ? 'own' : 'cottage'), roof: mine?.roof ?? 0 } : null);
    const own = mine?.area === p.area && mine.no === p.no;
    // the house stays between the buttons above and the sheet below, which is taller for my own
    camera.fly({ x: p.x, z: p.z, d: camera.wide(own ? 62 : 52) }, 900);
    camera.raise(own ? 0.17 : 0.1);
  };
  const showLand = () => {
    close();
    const on = filter !== 'land';
    setFilter(on ? 'land' : null);
    const a = areaById(now ? bestArea(now) : 'i1-a')!;
    if (on) camera.fly({ x: a.x, z: a.z, d: camera.wide(92) });
  };
  const goHome = () => {
    if (!mine) return filter === 'land' ? undefined : showLand();
    setFilter(null);
    const p = plotAt(mine.area, mine.no);
    if (p) openPlot(p);
  };
  // from a notification: straight to the building it is about, as soon as the map knows it
  const opened = useRef(openPlot);
  opened.current = openPlot;
  const answered = useRef<string | null>(null);
  const { stale } = land;
  // while the session is still being read the map is the one of somebody without an account: it knows no buildings
  const ready = land.kind === 'server' ? now : undefined;
  useEffect(() => {
    if (!called) answered.current = null;
    if (!called || !ready || answered.current === called) return;
    const b = ready.buildings.find((x) => x.id === called);
    const p = b && plotAt(b.area, b.no);
    if (p) {
      answered.current = called;
      opened.current(p);
    } else if (answered.current !== `?${called}`) {
      // newer than what was read last
      answered.current = `?${called}`;
      stale();
    }
  }, [called, ready, stale]);
  /** The floor I could have grows on the building while I read the agreement. */
  const place = plot ? `${plot.area}:${plot.no}` : null;
  const showFloor = useCallback(
    (floor: number | null) => {
      if (!place) return;
      const [area, no] = place.split(':');
      setTried(floor === null ? null : { area: area!, no: Number(no), style: 'cottage', roof: 0, floor });
    },
    [place],
  );
  const showFounding = (look: Founding) => {
    if (mine) setTried({ area: mine.area, no: mine.no, style: mine.style, roof: mine.roof, founding: look });
  };
  const startFounding = () => {
    setFounding('form');
    showFounding({ shape: 0, colour: 0, community: false });
    const p = mine && plotAt(mine.area, mine.no);
    if (p) camera.fly({ x: p.x, z: p.z, d: camera.wide(58), yaw: p.ry + 0.42 }, 1000);
    camera.raise(0.25);
  };
  /** The nearest free plot, for a building that is full. */
  const nextTo = (from: Plot) => {
    const all = (now?.areas ?? []).flatMap((a) => (areaById(a.id)?.plots ?? []).filter((p) => !a.taken.includes(p.no)));
    const best = all.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
    close();
    if (!best) return;
    setFilter('land');
    camera.fly({ x: best.x, z: best.z, d: camera.wide(70) });
  };
  const openVenue = (id: string) => {
    const v = VENUE_SPOTS.find((x) => x.id === id)!;
    setSelected(`v:${id}`);
    camera.fly({ x: v.x, z: v.z, d: camera.wide(v.size > 11 ? 92 : 68) }, 900);
    camera.raise(0.2);
  };
  const onTap = (sign: Sign | null, ground: { x: number; z: number } | null) => {
    if (sign?.kind === 'venue') return openVenue(sign.id.slice(2));
    if (sign?.kind === 'zone') {
      const z = ZONES.find((x) => `z:${x.id}` === sign.id)!;
      return camera.fly({ ...z.look, d: camera.wide(z.look.d) });
    }
    if (sign?.kind === 'island') {
      const n = Number(sign.id.slice(2));
      const is = islandAt(n);
      return camera.fly(n === 1 ? { x: -4, z: 0, d: camera.wide(300) } : { x: is.x, z: is.z, d: camera.wide(260) });
    }
    if (sign?.kind === 'friend' || sign?.kind === 'plot' || sign?.kind === 'home' || sign?.kind === 'mine') {
      const p = plotAt(sign.id.split(':')[1]!, Number(sign.id.split(':')[2]));
      return p ? openPlot(p) : undefined;
    }
    if (sign?.kind === 'area') return camera.fly({ x: sign.x, z: sign.z, d: camera.wide(88) });
    if (sign || !ground) return;
    const hit = VENUE_SPOTS.filter((v) => names.has(v.id) && Math.max(Math.abs(ground.x - v.x), Math.abs(ground.z - v.z)) < v.size).sort((a, b) => Math.hypot(ground.x - a.x, ground.z - a.z) - Math.hypot(ground.x - b.x, ground.z - b.z))[0];
    if (hit) return openVenue(hit.id);
    const p = plotUnder(now, ground.x, ground.z, camera.d > 120 ? 1 : 0.4);
    if (p && camera.d < 190) return openPlot(p);
    if (p) return camera.fly({ x: p.x, z: p.z, d: camera.wide(88) });
    if (selected) close();
  };
  const showVenues = () => {
    const on = filter !== 'venues';
    setFilter(on ? 'venues' : null);
    if (on) camera.fly({ x: -4, z: -4, d: camera.wide(235) });
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };
  const mark = useMemo(() => (venue ? { x: venue.x, z: venue.z, size: venue.size + 2.5 } : plot ? { x: plot.x, y: plot.y, z: plot.z, size: 6.2 } : null), [venue, plot]);
  const count = t('multiplayer.worldDiscoverScreen.venueCount', { count: types.length });
  return (
    <View style={styles.root} onLayout={onLayout}>
      {mounted && size ? (
        <MapSurface
          width={size.w}
          height={size.h}
          camera={camera}
          signs={signs}
          filter={filter}
          selected={selected}
          mark={mark}
          people={people}
          islands={islands}
          top={insets.top + 120}
          paused={!focused}
          dress={dress}
          still={still}
          onTap={onTap}
          onReady={() => {
            if (!greeted.current) camera.fly(camera.whole(), 1900);
            greeted.current = true;
          }}
          onFail={onFail}
        />
      ) : null}

      <View style={[styles.top, { top: insets.top + 4 }]} pointerEvents="box-none">
        <View style={styles.row} pointerEvents="box-none">
          <GlassSurface role="bar" radius={28} contentStyle={styles.title}>
            <Text variant="bodyStrong" accessibilityRole="header" style={{ fontSize: 17 }}>
              {t('navigation.tabs.world')}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {total > 0 ? `${count} · ${t('home.hero.inside', { count: total })}` : count}
            </Text>
          </GlassSurface>
          <View style={{ flex: 1 }} pointerEvents="none" />
          <IconButton icon="list" variant="hud" label={t('map.bar.list')} onPress={onList} />
          <IconButton icon="search" variant="hud" label={t('explore.screen.searchPlaceholder')} onPress={() => router.push(ROUTES.search)} />
          <IconButton icon="plus" variant="solid" size={48} label={t('common.shared.createRoom')} onPress={() => router.push(ROUTES.worldCreate(joined?.room.venueId && names.has(joined.room.venueId) ? joined.room.venueId : 'cafe'))} />
        </View>
        <View style={styles.row} pointerEvents="box-none">
          <Chip icon="building" label={t('map.bar.venues')} selected={filter === 'venues'} onPress={showVenues} />
          {now ? <Chip icon="pin" label={t('map.bar.land')} selected={filter === 'land'} onPress={showLand} /> : null}
          {now ? <Chip icon="home" label={t('map.bar.home')} selected={isMine} onPress={goHome} /> : null}
        </View>
        {homesOn && mine ? <KnockCard /> : null}
        {now && !selected ? (
          <DealBanner
            land={now}
            onOpen={(area, no) => {
              const p = plotAt(area, no);
              if (p) openPlot(p);
            }}
          />
        ) : null}
      </View>

      {filter === 'land' && now && !selected ? (
        <View style={[styles.hint, { bottom: Math.max(bar, insets.bottom) + 16 }]} pointerEvents="none">
          <GlassSurface role="bar" radius={22} contentStyle={styles.hintIn}>
            <Text variant="bodyStrong" accessibilityLiveRegion="polite">
              {mine ? t('map.plot.hintMove') : t('map.plot.hint')}
            </Text>
          </GlassSurface>
        </View>
      ) : null}

      <View style={[styles.tools, { bottom: Math.max(bar, insets.bottom) + 16 }]} pointerEvents="box-none">
        <IconButton icon="plus" variant="hud" label={t('map.bar.closer')} onPress={() => camera.fly({ ...camera.look, d: camera.d * 0.55 }, 420)} />
        <IconButton icon="minus" variant="hud" label={t('map.bar.farther')} onPress={() => camera.fly({ ...camera.look, d: camera.d * 1.8 }, 420)} />
        <IconButton
          icon="globe"
          variant="hud"
          label={t('map.bar.whole')}
          onPress={() => {
            setFilter(null);
            camera.fly(camera.whole());
          }}
        />
        <IconButton icon="sliders" variant="hud" label={t('multiplayer.quality.title')} onPress={() => setGraphics(true)} />
      </View>

      <GraphicsMenu visible={graphics} view="map" onClose={() => setGraphics(false)} />
      <VenueSheet venueId={venue?.id ?? null} name={venue ? (names.get(venue.id) ?? '') : ''} about={types.find((x) => x.definition.id === venue?.id)?.definition.description ?? ''} live={venue ? live[venue.id] : undefined} onClose={close} />
      <PlotSheet
        picked={plot && areaState && isFree ? { plot, area: areaById(plot.area)!, state: areaState } : null}
        land={land}
        onTaken={() => {
          setFilter(null);
          setTried(null);
          camera.raise(0.17);
        }}
        onClose={close}
      />
      <HomeSheet home={neighbour} where={where(plot)} homesOn={homesOn} onClose={close} />
      <BuildingSheet
        building={building}
        where={where(plot)}
        picture={building?.community?.avatarPath ? (pictures[building.community.avatarPath] ?? null) : null}
        me={me.userId}
        mine={mine}
        myPlace={where(mine)}
        built={built}
        homesOn={homesOn}
        chatOn={chatOn}
        land={land}
        actions={actions}
        onOffer={showFloor}
        onMove={() => {
          setFilter(null);
          showLand();
        }}
        onElsewhere={() => plot && nextTo(plot)}
        onClose={close}
      />
      <FoundSheet
        visible={isMine && !building && founding === 'form'}
        look={tried?.founding ?? { shape: 0, colour: 0, community: false }}
        communitiesOn={communitiesOn}
        actions={actions}
        onLook={showFounding}
        onDone={() => setFounding('made')}
        onClose={close}
      />
      <MyLandSheet
        visible={isMine && !building && founding === 'no'}
        mine={mine}
        where={where(mine)}
        me={me.userId}
        built={built}
        homesOn={homesOn}
        land={land}
        onFound={startFounding}
        onTry={(look) => setTried(look && mine ? { area: mine.area, no: mine.no, ...look } : null)}
        onMove={() => {
          setFilter(null);
          showLand();
        }}
        onClose={close}
      />
    </View>
  );
}
