import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { eventWhen, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { venueCardArt, venueHeroArt } from '@/core/venueArt';
import { useOpenVenueTypes } from '@/features/venues';
import { Chip, DemoDataNotice, IconButton, ImageTile, Notice, Screen } from '@/shared/components';

import { orderVenues, sortCategories } from '../engine/discoverOrder';
import { useFavoriteVenues, useWorldContext, useWorldEvents } from '../hooks';
import { useLiveVenues } from '../hooks/useLiveVenues';
import { useWorldSessionStore } from '../store/worldSessionStore';

const createStyles = (t: Theme) => ({
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  actions: { flexDirection: 'row' as const, gap: 8 },
  columns: { flexDirection: 'row' as const, gap: 10 },
  column: { flex: 1, gap: 10 },
});

/**
 * The venues as a list: the place you are in (or the busiest one) large, then every other venue as a picture with who is inside.
 * `onMap`: goes back to the map this list stands in for. `notice`: why the list is shown instead.
 */
export function WorldDiscoverScreen({ onMap, notice }: { onMap?: () => void; notice?: string }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { live } = useWorldContext();
  const types = useOpenVenueTypes();
  const venues = useLiveVenues();
  const events = useWorldEvents();
  const { favorites } = useFavoriteVenues();
  const joined = useWorldSessionStore((s) => s.joined);
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => sortCategories(types.map((x) => x.definition.category)), [types]);

  const people = (id: string) => venues[id]?.people ?? 0;
  const friends = (id: string) => venues[id]?.friends.length ?? 0;
  const next = (id: string) => events.data?.find((e) => e.venueId === id && Date.parse(e.startsAt) > Date.now());
  const line = (id: string) => {
    if (people(id) > 0) {
      const inside = t('explore.screen.people', { count: people(id) });
      return friends(id) > 0 ? `${inside} · ${t('multiplayer.worldDiscoverScreen.friends', { count: friends(id) })}` : inside;
    }
    const event = next(id);
    return event ? eventWhen(event.title, event.startsAt) : t('multiplayer.worldDiscoverScreen.empty');
  };

  const shown = types.filter((x) => !category || x.definition.category === category).map((x) => x.definition.id);
  const ordered = orderVenues(shown, { favorites, people, current: joined?.room.venueId ?? null });
  const hero = ordered.hero;
  const name = (id: string) => types.find((x) => x.definition.id === id)!.definition.name;
  const total = types.reduce((n, x) => n + people(x.definition.id), 0);
  const count = t('multiplayer.worldDiscoverScreen.venueCount', { count: types.length });

  return (
    <Screen
      safeTop
      gap={12}
      title={t('navigation.tabs.world')}
      subtitle={total > 0 ? `${count} · ${t('home.hero.inside', { count: total })}` : count}
      headerRight={
        <View style={styles.actions}>
          {onMap ? <IconButton icon="globe" label={t('multiplayer.worldDiscoverScreen.map')} onPress={onMap} /> : null}
          <IconButton icon="search" label={t('explore.screen.searchPlaceholder')} onPress={() => router.push(ROUTES.search)} />
          <IconButton icon="plus" variant="solid" label={t('common.shared.createRoom')} onPress={() => router.push(ROUTES.worldCreate(hero ?? 'cafe'))} />
        </View>
      }
      refreshing={events.isRefetching}
      onRefresh={() => void events.refetch()}
    >
      {notice ? <Notice tone="warning" message={notice} /> : null}
      {live ? null : <DemoDataNotice message={t('multiplayer.worldDiscoverScreen.demoWorldOtherPeopleRooms')} />}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        <Chip label={t('explore.screen.all')} selected={category === null} onPress={() => setCategory(null)} />
        {categories.map((c) => (
          <Chip key={c} label={td(`venues.category.${c}`, c)} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
        ))}
      </ScrollView>

      {hero ? (
        <ImageTile
          source={venueHeroArt(hero)}
          height={220}
          title={name(hero)}
          subtitle={line(hero)}
          badge={joined?.room.venueId === hero ? t('multiplayer.worldDiscoverScreen.resume') : undefined}
          onPress={() => router.push(joined?.room.venueId === hero ? ROUTES.worldRoom(joined.room.id) : ROUTES.worldVenue(hero))}
        />
      ) : null}

      <View style={styles.columns}>
        {[0, 1].map((column) => (
          <View key={column} style={styles.column}>
            {ordered.rest
              .filter((_, i) => i % 2 === column)
              .map((id) => (
                <ImageTile key={id} source={venueCardArt(id)} height={150} radius={20} title={name(id)} subtitle={line(id)} onPress={() => router.push(ROUTES.worldVenue(id))} />
              ))}
          </View>
        ))}
      </View>
    </Screen>
  );
}
