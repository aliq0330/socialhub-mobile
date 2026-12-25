import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueHeroArt } from '@/core/venueArt';
import { useVenueTypes } from '@/features/venues';
import { ActionMenu, Card, Chip, EmptyState, IconButton, ImageTile, LoadMore, Notice, QueryBoundary, Screen, SectionHeader, Text } from '@/shared/components';

import { EventRow } from '../components/EventRow';
import { addDays, dayKey, groupByDay, startOfDay, weekDays } from '../engine/calendar';
import { EVENT_CATEGORIES, type EventCategory, type EventItem, type EventTab } from '../engine/types';
import { useDiscoverEvents } from '../hooks/eventQueries';
import { CATEGORY_LABEL, TAB_LABEL } from '../labels';
import { eventsService } from '../services';

/** The tabs in the order of the chips: the four of the design first, the others after them. */
const TABS: readonly EventTab[] = ['upcoming', 'joined', 'friends', 'created', 'live', 'community', 'invited', 'past'];

const createStyles = (t: Theme) => ({
  strip: { flexDirection: 'row' as const, gap: 5 },
  day: { flex: 1, height: 64, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
});

export function EventsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const venues = useVenueTypes();
  const [tab, setTab] = useState<EventTab>('upcoming');
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const query = useDiscoverEvents(tab, category, '');
  const week = useMemo(() => weekDays(Date.now(), 1), []);

  if (eventsService.source === 'unavailable') {
    return (
      <Screen safeTop back title={t('common.shared.events')}>
        <Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} />
      </Screen>
    );
  }

  const first = query.data?.[0];
  const highlighted = picked ?? (first ? dayKey(Date.parse(first.startsAt)) : dayKey(Date.now()));
  const dayTitle = (key: string, at: number) => {
    if (key === dayKey(Date.now())) return t('events.screen.today');
    if (key === dayKey(addDays(startOfDay(Date.now()), 1))) return t('events.screen.tomorrow');
    return formatDate(at, at - Date.now() < 7 * 86_400_000 && at > Date.now() ? 'weekdayLong' : 'dayMonthWeekday');
  };
  const venueName = (id: string) => venues.find((v) => v.definition.id === id)?.definition.name ?? id;
  const heroLine = (e: EventItem) =>
    [isDemoId(e.ownerId) ? t('common.demo.item') : null, e.status === 'live' || e.status === 'paused' ? t('events.statuses.live') : null, formatTime(e.startsAt), t('events.card.joining', { count: e.goingCount })].filter(Boolean).join(' · ');

  return (
    <Screen
      safeTop
      back
      gap={12}
      title={t('common.shared.events')}
      headerRight={<IconButton icon="plus" variant="solid" label={t('events.screen.createShort')} onPress={() => router.push(ROUTES.eventNew)} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <View style={styles.strip}>
        {week.map((cell) => {
          const on = cell.key === highlighted;
          return (
            <Pressable
              key={cell.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={formatDate(cell.at, 'long')}
              onPress={() => setPicked(picked === cell.key ? null : cell.key)}
              style={[styles.day, { backgroundColor: on ? colors.primary : colors.surface }]}
            >
              <Text variant="captionStrong" style={{ color: on ? colors.onPrimary : colors.text, fontSize: 11, lineHeight: 15 }}>
                {formatDate(cell.at, 'weekdayShort')}
              </Text>
              <Text variant="title" style={{ color: on ? colors.onPrimary : colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800' }}>
                {cell.day}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {TABS.map((id) => (
          <Chip key={id} label={id === 'upcoming' ? t('events.screen.allCategories') : TAB_LABEL[id]} selected={tab === id} onPress={() => setTab(id)} />
        ))}
        <Chip label={category ? CATEGORY_LABEL[category] : t('events.form.category')} icon="chevron-down" selected={category !== null} onPress={() => setPicking(true)} />
      </ScrollView>
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle={t('events.screen.emptyTitle')}
        emptyDescription={t(tab === 'invited' ? 'events.screen.emptyInvited' : tab === 'created' ? 'events.screen.emptyCreated' : 'events.screen.emptyDescription')}
        emptyIcon="calendar-outline"
      >
        {(events) => {
          // A picked day narrows the list to it; the highlight alone (the next event's day) does not.
          const groups = groupByDay(events).filter((g) => picked === null || g.key === picked);
          if (groups.length === 0) return <EmptyState icon="calendar-outline" title={t('events.screen.emptyTitle')} description={t('events.screen.emptyDescription')} />;
          const hero = groups[0]!.events[0]!;
          return (
            <View style={{ gap: 12 }}>
              {groups.map((g, i) => {
                const rows = i === 0 ? g.events.slice(1) : g.events;
                return (
                  <View key={g.key} style={{ gap: 12 }}>
                    <SectionHeader flush title={dayTitle(g.key, g.at)} />
                    {i === 0 ? (
                      <ImageTile
                        source={hero.coverImage ? { uri: hero.coverImage } : venueHeroArt(hero.venueId)}
                        height={190}
                        title={hero.title}
                        subtitle={heroLine(hero)}
                        onPress={() => router.push(ROUTES.event(hero.id))}
                      />
                    ) : null}
                    {rows.length > 0 ? (
                      <Card padded={false}>
                        <View style={{ padding: 8 }}>
                          {rows.map((e) => (
                            <EventRow key={e.id} event={e} venue={venueName(e.venueId)} />
                          ))}
                        </View>
                      </Card>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        }}
      </QueryBoundary>
      <LoadMore query={query} />
      <ActionMenu
        visible={picking}
        title={t('events.form.category')}
        onClose={() => setPicking(false)}
        actions={[null, ...EVENT_CATEGORIES].map((c) => ({
          key: c ?? 'all',
          label: c ? CATEGORY_LABEL[c] : t('events.screen.allCategories'),
          selected: category === c,
          onPress: () => setCategory(c),
        }))}
      />
    </Screen>
  );
}
