import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTabBarSpace } from '@/core/navigation/useTabBarSpace';
import { useStyles, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { useLiveVenues, useWorldSessionStore } from '@/features/world';
import { Chip, GlassSurface, IconButton, Text } from '@/shared/components';

import { MapSurface } from '../components/MapSurface';
import { VenueSheet } from '../components/VenueSheet';
import { MapCamera, type Look } from '../engine/camera';
import { letters, type MapFilter, type Sign } from '../engine/labels';
import { islandAt, islandSpot, reachOf, VENUE_SPOTS, ZONES } from '../engine/layout';
import { areaName, islandName } from '../names';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: t.layout.screenPadding, right: t.layout.screenPadding, gap: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  title: { paddingHorizontal: 16, height: 56, justifyContent: 'center' as const },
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
  const types = useVenueTypes();
  const live = useLiveVenues();
  const joined = useWorldSessionStore((s) => s.joined);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [filter, setFilter] = useState<MapFilter>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const islands = 1;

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

  const [camera] = useState(() => new MapCamera(reachOf(islands), lastLook ?? { x: 0, z: 0, d: 720 }));
  useEffect(() => camera.set({ still, reach: reachOf(islands) }), [camera, still, islands]);
  const greeted = useRef(lastLook !== null);
  useEffect(() => () => void (lastLook = camera.look), [camera]);

  const names = useMemo(() => new Map(types.map((x) => [x.definition.id, x.definition.name])), [types]);
  const people = useMemo(() => Object.fromEntries(Object.entries(live).map(([id, v]) => [id, v.people])), [live]);
  const total = Object.values(people).reduce((a, b) => a + b, 0);

  const signs = useMemo<Sign[]>(() => {
    const out: Sign[] = [];
    for (const z of ZONES) {
      const count = z.venues.filter((id) => names.has(id)).length;
      if (count) out.push({ id: `z:${z.id}`, kind: 'zone', x: z.x, y: z.y, z: z.z, title: t(`map.zones.${z.id}`), note: t('multiplayer.worldDiscoverScreen.venueCount', { count }), wide: 0 });
    }
    for (let n = 1; n <= islands; n++) for (const a of islandAt(n).areas) out.push({ id: `a:${a.id}`, kind: 'area', x: a.x, y: 3, z: a.z, title: areaName(t, a), note: t('map.area.soon'), wide: 0 });
    const next = islandSpot(islands + 1);
    out.push({ id: 'soon', kind: 'soon', x: next.x, y: 4, z: next.z, title: islandName(t, islands + 1), note: t('map.island.soon'), wide: 0 });
    for (const v of VENUE_SPOTS) {
      const title = names.get(v.id);
      if (title) out.push({ id: `v:${v.id}`, kind: 'venue', x: v.x, y: v.top, z: v.z, title, note: String(people[v.id] ?? 0), wide: letters(title, 7.6) + 62 + (people[v.id] ? 28 : 0) });
    }
    return out;
  }, [names, people, t]);

  const venue = selected?.startsWith('v:') ? VENUE_SPOTS.find((v) => v.id === selected.slice(2)) : undefined;
  const close = () => {
    setSelected(null);
    camera.raise(0);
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
    if (sign?.kind === 'area') return camera.fly({ x: sign.x, z: sign.z, d: camera.wide(88) });
    if (sign || !ground) return;
    const hit = VENUE_SPOTS.filter((v) => names.has(v.id) && Math.max(Math.abs(ground.x - v.x), Math.abs(ground.z - v.z)) < v.size).sort((a, b) => Math.hypot(ground.x - a.x, ground.z - a.z) - Math.hypot(ground.x - b.x, ground.z - b.z))[0];
    if (hit) openVenue(hit.id);
  };
  const showVenues = () => {
    const on = filter !== 'venues';
    setFilter(on ? 'venues' : null);
    if (on) camera.fly({ x: 0, z: -4, d: camera.wide(235) });
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };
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
          mark={venue ? { x: venue.x, z: venue.z, size: venue.size + 2.5 } : null}
          people={people}
          islands={islands}
          top={insets.top + 120}
          paused={!focused}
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
        </View>
      </View>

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
      </View>

      <VenueSheet venueId={venue?.id ?? null} name={venue ? (names.get(venue.id) ?? '') : ''} about={types.find((x) => x.definition.id === venue?.id)?.definition.description ?? ''} live={venue ? live[venue.id] : undefined} onClose={close} />
    </View>
  );
}
