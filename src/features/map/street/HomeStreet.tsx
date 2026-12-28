import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useHomeInView } from '@/core/screens/headerContext';
import { useTheme, withAlpha } from '@/core/theme';
import { useCreatorAvatarOf } from '@/features/avatar';
import { StickerView } from '@/features/chat';
import { useFriendPlaces } from '@/features/friends';
import { Avatar, Button, Icon, Notice, Text } from '@/shared/components';

import { TALL, placeAt, placesOf, streetSize, whereIs, type StreetPlace } from '../engine/street';
import { useStreet } from '../hooks/useStreet';
import { STREET_PICTURES } from './pictures';
import { StreetHouse } from './StreetHouse';
import { PANEL_HEIGHT, StreetPanel } from './StreetPanel';
import { StreetPeople, type StreetScene } from './StreetPeople';

/** Heights in points: the row of the app's name, the faces, the pavement, and the gap between a house's lower edge and the pavement. */
const NAME = 62;
const FACES = 92;
const PAVEMENT = 60;
/** The floating tab bar with its round button. */
const BAR = 106;
/** The far town is a picture of this size that repeats; it moves this much slower than the street. */
const TOWN = { w: 1200, h: 300, shown: 0.62, slow: 0.22 };
const STARS = [[8, 30, 2], [22, 66, 3], [37, 18, 2], [47, 88, 2], [58, 42, 3], [71, 12, 2], [79, 96, 2], [90, 58, 3], [14, 150, 2], [33, 190, 3], [64, 168, 2], [93, 205, 2]] as const;

/** Opening of the Home tab: my street. My house, my friends' houses, their lights, and me walking from door to door (docs/HOME-STREET.md). */
export function HomeStreet() {
  const t = useT();
  const { colors, isDark } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const homesOn = useIsModuleAvailable('homes');
  const { street, me, focused, failed, retry } = useStreet();
  const venues = useFriendPlaces();
  const inView = useHomeInView();

  const { step, side, metre } = streetSize(width, height - insets.top - insets.bottom - NAME - FACES - PAVEMENT - PANEL_HEIGHT - 16 - BAR);
  const places = useMemo<StreetPlace[]>(() => (street ? placesOf(street) : []), [street]);
  const [index, setIndex] = useState(0);
  const at = Math.min(index, Math.max(0, places.length - 1));
  const here = places[at];

  // ---- moving along the street --------------------------------------------------------------------------------------------------------
  const roll = useRef<ScrollViewInstance>(null);
  const [moved] = useState(() => new Animated.Value(0));
  const scroll = useRef(0);
  const walk = useRef(0);
  const count = places.length;
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: moved } } }], {
        useNativeDriver: true,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          scroll.current = e.nativeEvent.contentOffset.x;
          setIndex(placeAt(scroll.current, step, Math.max(1, count)));
        },
      }),
    [moved, step, count],
  );
  const halt = useCallback(() => cancelAnimationFrame(walk.current), []);
  useEffect(() => halt, [halt]);
  const goTo = useCallback(
    (to: number) => {
      halt();
      const from = scroll.current;
      const far = to * step - from;
      if (still || Math.abs(far) < 1) return roll.current?.scrollTo({ x: to * step, animated: false });
      // at the pace of somebody who walks, faster when it is far
      const lasts = Math.min(1900, 650 + 260 * Math.abs(far / step));
      const began = Date.now();
      const go = () => {
        const k = Math.min(1, (Date.now() - began) / lasts);
        roll.current?.scrollTo({ x: from + far * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2), animated: false });
        if (k < 1) walk.current = requestAnimationFrame(go);
      };
      walk.current = requestAnimationFrame(go);
    },
    [halt, step, still],
  );
  const faces = useRef<ScrollViewInstance>(null);
  useEffect(() => faces.current?.scrollTo({ x: Math.max(0, at * 70 - width / 2 + 50), animated: !still }), [at, width, still]);

  // ---- the people ---------------------------------------------------------------------------------------------------------------------
  const friend = here?.kind === 'friend' ? here.friend : null;
  const isIn = friend !== null && whereIs(friend, venues[friend.id]?.venueId) === 'home';
  const mine = useCreatorAvatarOf(focused ? me.userId : null).data?.config ?? null;
  const theirs = useCreatorAvatarOf(isIn && friend.floor === null ? friend.id : null).data?.config ?? null;
  const [drawn, setDrawn] = useState<{ mine: boolean; guest: string | null }>({ mine: false, guest: null });
  const [no3d, setNo3d] = useState(false);
  const scene: StreetScene = {
    mine,
    stand: width / 2 - step * (here?.kind === 'me' ? 0.13 : 0.2),
    guest: theirs && friend ? { id: friend.id, config: theirs, at: side + at * step + step * 0.73 } : null,
    width,
    metre,
    still,
  };
  // with nobody to draw there is no 3D view at all
  const people3d = focused && !no3d && street !== undefined && (mine !== null || theirs !== null);
  useEffect(() => {
    if (!people3d) setDrawn({ mine: false, guest: null });
  }, [people3d]);

  const top = insets.top + NAME;
  const sceneHeight = PAVEMENT + step * TALL;
  const { sky, orb, star, town, ground, joint, kerb, pole, lamp } = colors.street;
  const short = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  const length = side * 2 + step * Math.max(1, count);

  return (
    <View style={{ backgroundColor: colors.background }}>
      <LinearGradient colors={sky} style={{ paddingTop: top }}>
        {isDark ? STARS.map(([x, y, s]) => <View key={`${x}`} style={{ position: 'absolute', left: `${x}%`, top: y + insets.top * 0.5, width: s, height: s, borderRadius: s, backgroundColor: star, opacity: 0.7 }} />) : null}

        <ScrollView ref={faces} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={t('map.street.faces')} style={{ height: FACES, flexGrow: 0, zIndex: 2 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 6 }}>
          {places.map((p, i) => {
            if (p.kind === 'free') return null;
            const f = p.kind === 'friend' ? p.friend : null;
            const venue = f ? venues[f.id] : undefined;
            const out = f ? whereIs(f, venue?.venueId) === 'out' : false;
            const name = f ? short(f.name) : t('map.street.you');
            return (
              <Pressable key={f?.id ?? 'me'} accessibilityRole="button" accessibilityState={{ selected: i === at }} accessibilityLabel={[f?.name ?? name, out ? venue!.venueName : null].filter(Boolean).join(', ')} onPress={() => goTo(i)} style={{ width: 64, alignItems: 'center', paddingTop: 4, gap: 5 }}>
                <View style={{ opacity: !f || f.online || out ? 1 : 0.55 }}>
                  <Avatar name={f?.name ?? me.displayName} userId={f?.id ?? me.userId} uri={f ? f.avatarUrl : me.avatarUrl} size={52} ring={i === at} />
                  {f?.online && !out ? <View style={{ position: 'absolute', right: 2, bottom: 2, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.background, backgroundColor: colors.success }} /> : null}
                </View>
                {out ? (
                  <View style={{ position: 'absolute', top: 44, left: -7, right: -7, alignItems: 'center' }}>
                  <View style={{ maxWidth: 78, paddingHorizontal: 7, height: 17, borderRadius: 9, justifyContent: 'center', backgroundColor: colors.inverse }}>
                    <Text numberOfLines={1} style={{ fontSize: 9.5, lineHeight: 13, fontWeight: '700', color: colors.onInverse }}>{venue!.venueName}</Text>
                  </View>
                  </View>
                ) : null}
                <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, fontWeight: '600', maxWidth: 64 }}>{name}</Text>
              </Pressable>
            );
          })}
          {street ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(street.total > street.friends.length ? ROUTES.friends : ROUTES.findFriends)} style={{ width: 64, alignItems: 'center', paddingTop: 4, gap: 5 }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderStyle: 'dashed', borderColor: withAlpha(colors.text, 0.45), alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={street.total > street.friends.length ? 'people' : 'plus'} size={22} />
              </View>
              <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, fontWeight: '600', maxWidth: 64 }}>{street.total > street.friends.length ? t('home.links.all') : t('map.street.add')}</Text>
            </Pressable>
          ) : null}
        </ScrollView>

        <View style={{ height: sceneHeight }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: 34, top: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: orb, boxShadow: `0 0 34px 6px ${withAlpha(orb, 0.35)}` }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: PAVEMENT, height: TOWN.h * TOWN.shown, overflow: 'hidden' }}>
            <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: Animated.multiply(moved, -TOWN.slow) }] }}>
              {Array.from({ length: Math.ceil((width + length * TOWN.slow) / (TOWN.w * TOWN.shown)) }, (_, i) => (
                <View key={i} style={{ width: TOWN.w * TOWN.shown, height: TOWN.h * TOWN.shown }}>
                  <Image source={STREET_PICTURES.town} style={{ position: 'absolute', width: '100%', height: '100%', tintColor: town }} />
                  <Image source={STREET_PICTURES.panes} style={{ position: 'absolute', width: '100%', height: '100%', tintColor: lamp, opacity: isDark ? 0.75 : 0.6 }} />
                </View>
              ))}
            </Animated.View>
          </View>
          <LinearGradient pointerEvents="none" colors={[ground, kerb]} locations={[0.8, 0.8]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: PAVEMENT }} />

          <Animated.ScrollView
            ref={roll as never}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            scrollEventThrottle={16}
            onScroll={onScroll}
            onScrollBeginDrag={halt}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: PAVEMENT + step }}
            contentContainerStyle={{ width: length, height: PAVEMENT + step }}
          >
            {Array.from({ length: Math.ceil(length / 58) }, (_, i) => <View key={i} pointerEvents="none" style={{ position: 'absolute', left: i * 58, bottom: PAVEMENT * 0.2, width: 2, height: PAVEMENT * 0.8, backgroundColor: joint }} />)}
            {places.map((p, i) => {
              const f = p.kind === 'friend' ? p.friend : null;
              const venue = f ? venues[f.id] : undefined;
              const state = f ? whereIs(f, venue?.venueId) : 'home';
              const near = Math.abs(i - at) < 3;
              const left = side + i * step;
              const face = f && state === 'home' && (f.floor !== null || (i === at && drawn.guest !== f.id && !theirs)) ? { name: f.name, uri: f.avatarUrl, ring: true } : null;
              return (
                <View key={f?.id ?? `${p.kind}${i}`} style={{ position: 'absolute', left, bottom: PAVEMENT - 2, width: step, height: step }}>
                  {near ? (
                    <StreetHouse
                      home={p.kind === 'free' ? null : p.kind === 'me' ? p.home : p.friend}
                      id={f?.id ?? me.userId}
                      step={step}
                      lit={state === 'home'}
                      label={f ? t('map.street.house', { name: f.name }) : p.kind === 'me' ? t('map.street.mine') : t('map.street.invite')}
                      note={state === 'out' ? venue!.here : undefined}
                      face={face}
                      onPress={() => (p.kind === 'free' && i === at ? router.push(ROUTES.findFriends) : goTo(i))}
                    />
                  ) : null}
                </View>
              );
            })}
            {places.map((p, i) => (
              <View key={`l${i}`} pointerEvents="none" style={{ position: 'absolute', left: side + i * step - 13, bottom: PAVEMENT * 0.52, width: 26, alignItems: 'center' }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: lamp, boxShadow: `0 0 22px 7px ${withAlpha(lamp, 0.4)}` }} />
                <View style={{ width: 4, height: 128, backgroundColor: pole }} />
              </View>
            ))}
            {street && (street.friends.length === 0 || at < 2) ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: side + step * 0.72, bottom: PAVEMENT * 0.36 }}>
                <StickerView id={street.friends.length ? 'hello' : 'sleep'} size={84} loops={still ? 0 : -1} />
              </View>
            ) : null}
          </Animated.ScrollView>

          {people3d ? <StreetPeople scene={scene} scroll={scroll} seen={inView} style={{ position: 'absolute', left: 0, right: 0, bottom: 8, height: metre * 2.4 }} onDrawn={setDrawn} onFailed={() => setNo3d(true)} /> : null}
          {friend && drawn.guest === friend.id ? (
            <Animated.View pointerEvents="none" style={{ position: 'absolute', left: side + at * step + step * 0.73 - 60, width: 120, alignItems: 'center', bottom: 12 + metre * 2.08, transform: [{ translateX: Animated.multiply(moved, -1) }] }}>
              <View style={{ paddingHorizontal: 11, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.inverse }}>
                <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onInverse }}>{short(friend.name)}</Text>
              </View>
            </Animated.View>
          ) : null}
        </View>
      </LinearGradient>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {places.map((p, i) => <View key={i} style={{ width: i === at ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === at ? colors.primaryInk : colors.borderStrong }} />)}
      </View>
      {here ? (
        <StreetPanel place={here} where={friend ? venues[friend.id] : undefined} homesOn={homesOn} me={me.userId} />
      ) : failed ? (
        <View style={{ padding: 16, gap: 10 }}>
          <Notice tone="error" message={t('map.street.failed')} />
          <Button label={t('common.shared.tryAgain')} variant="secondary" compact onPress={retry} />
        </View>
      ) : (
        <View style={{ height: 84 }} />
      )}
    </View>
  );
}
