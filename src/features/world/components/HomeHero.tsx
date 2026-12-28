import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useTDynamic, useT } from '@/core/i18n';
import { useTabBarSpace } from '@/core/navigation/useTabBarSpace';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { venueHeroArt } from '@/core/venueArt';
import { useOpenVenueTypes } from '@/features/venues';
import { Button, FaceStack, IconButton, Text } from '@/shared/components';

import { useLiveVenues } from '../hooks/useLiveVenues';
import { useWorldContext } from '../hooks/useWorldContext';
import { worldLayouts } from '../layouts';
import { useWorldSessionStore } from '../store/worldSessionStore';

/** The venues the home screen shows one after another; the dark theme opens with the night. */
const ORDER = {
  dark: ['nightclub', 'cinema-hall', 'cafe', 'game-arcade', 'wedding-registry-office'],
  light: ['cafe', 'game-arcade', 'wedding-registry-office', 'cinema-hall', 'nightclub'],
};

const createStyles = (t: Theme) => ({
  root: { backgroundColor: t.colors.background },
  bars: { position: 'absolute' as const, left: 16, right: 16, flexDirection: 'row' as const, gap: 6 },
  barTouch: { flex: 1, height: 20, justifyContent: 'center' as const },
  bar: { height: 4, borderRadius: 2 },
  bottom: { position: 'absolute' as const, left: 20, right: 20, gap: 14 },
  count: { alignSelf: 'flex-start' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: t.colors.glassBar },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.colors.success },
  name: { fontSize: 46, lineHeight: 48, letterSpacing: -2.4 },
  who: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  actions: { flexDirection: 'row' as const, gap: 10, alignItems: 'center' as const },
});

/**
 * The top of the home screen while the map module (which has the street) is off: one venue after another, full screen, with the picture of its real 3D scene, how many people
 * are inside, which friends, and the way in. Tapping the picture or a bar at the top shows the next venue.
 */
export function HomeHero() {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const tabBar = useTabBarSpace();
  const types = useOpenVenueTypes();
  const live = useLiveVenues();
  const { services, me } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const venues = (isDark ? ORDER.dark : ORDER.light).filter((id) => types.some((v) => v.definition.id === id) && worldLayouts.get(id));
  const count = venues.length;
  if (count === 0) return null;
  const venueId = venues[index % count]!;
  const def = types.find((v) => v.definition.id === venueId)!.definition;
  const here = live[venueId];
  const friends = here?.friends ?? [];

  const names = friends.map((f) => f.name.split(/\s+/)[0] ?? f.name);
  // where in the venue they are ("on the dance floor")
  const spot = td(`venues.types.${venueId}.spot`, t('home.hero.somewhere'));
  const who =
    names.length === 0
      ? def.description
      : names.length === 1
        ? t('home.hero.oneFriend', { name: names[0]!, spot })
        : names.length === 2
          ? t('home.hero.twoFriends', { first: names[0]!, second: names[1]!, spot })
          : t('home.hero.manyFriends', { name: names[0]!, count: names.length - 1, spot });

  const enter = async () => {
    setBusy(true);
    setProblem(null);
    const layout = worldLayouts.get(venueId)!;
    const result = await services.rooms.quickJoin(venueId, layout.capacity.default, t('home.hero.roomName', { name: me.displayName, venue: def.name }));
    setBusy(false);
    if (!result.ok) return setProblem(result.message);
    setJoined(result.value);
    router.push(ROUTES.worldRoom(result.value.room.id));
  };

  return (
    <View style={[styles.root, { height }]}>
      <Image source={venueHeroArt(venueId)} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} accessibilityLabel={def.name} accessible />
      <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0.9), withAlpha(colors.background, 0)]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 170 }} />
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 0.9), colors.background]}
        locations={[0, 0.45, 1]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 480 }}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={t('home.hero.next')} onPress={() => setIndex((i) => (i + 1) % count)} style={{ position: 'absolute', left: 0, right: 0, top: 130, height: 380 }} />
      <View style={[styles.bars, { top: insets.top + 60 }]}>
        {venues.map((id, k) => (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={types.find((v) => v.definition.id === id)?.definition.name ?? id} onPress={() => setIndex(k)} style={styles.barTouch}>
            <View style={[styles.bar, { backgroundColor: k <= index % count ? colors.text : colors.surfaceSecondary }]} />
          </Pressable>
        ))}
      </View>
      <View style={[styles.bottom, { bottom: tabBar + 22 }]}>
        <View style={styles.count}>
          <View style={[styles.dot, here?.people ? null : { backgroundColor: colors.textMuted }]} />
          <Text variant="captionStrong">{here?.people ? t('home.hero.inside', { count: here.people }) : t('home.hero.empty')}</Text>
        </View>
        <Text variant="display" accessibilityRole="header" numberOfLines={2} style={styles.name}>
          {def.name}
        </Text>
        <View style={styles.who}>
          {friends.length > 0 ? <FaceStack size={40} max={2} people={friends.map((f) => ({ id: f.userId, name: f.name, uri: f.avatarUrl }))} /> : null}
          <Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
            {problem ?? who}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button label={t('home.hero.enter')} icon="arrow-right" height={60} flex loading={busy} onPress={() => void enter()} />
          <IconButton icon="people" size={60} label={t('home.hero.inviteFriends')} onPress={() => router.push(ROUTES.friends)} />
        </View>
      </View>
    </View>
  );
}
