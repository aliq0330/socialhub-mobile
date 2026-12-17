import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, Chip, NavBar, Notice, QueryBoundary, Screen, SearchField, Text } from '@/shared/components';

import { EventCard } from '../components/EventCard';
import { addDays, countsByDay, dayKey, groupByDay, startOfDay, weekDays } from '../engine/calendar';
import { EVENT_CATEGORIES, EVENT_TABS, type EventCategory, type EventTab } from '../engine/types';
import { useDiscoverEvents } from '../hooks/eventQueries';
import { CATEGORY_LABEL, TAB_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({
  titleBlock: { gap: 2 },
  strip: { flexDirection: 'row' as const, gap: 6 },
  day: { flex: 1, height: 62, borderRadius: t.radius.button, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 4, borderWidth: 1 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  chips: { flexDirection: 'row' as const, gap: 8 },
  group: { gap: 10 },
});

export function EventsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const hasVenues = useIsModuleAvailable('venues');
  const [tab, setTab] = useState<EventTab>('upcoming');
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search), 350);
    return () => clearTimeout(id);
  }, [search]);
  const query = useDiscoverEvents(tab, category, debounced);
  const week = useMemo(() => weekDays(Date.now(), 1), []);
  const todayKey = dayKey(Date.now());
  const counts = useMemo(() => countsByDay(query.data ?? []), [query.data]);

  if (eventsService.source === 'unavailable') {
    return (
      <Screen safeTop>
        <NavBar />
        <Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} />
      </Screen>
    );
  }

  const highlighted = picked ?? todayKey;
  const dayTitle = (key: string, at: number) => {
    const full = formatDate(at, 'long');
    if (key === todayKey) return `${t('events.screen.today')} · ${full}`;
    if (key === dayKey(addDays(startOfDay(Date.now()), 1))) return `${t('events.screen.tomorrow')} · ${full}`;
    return full;
  };

  return (
    <Screen safeTop gap={18} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <NavBar right={<Button label={t('events.screen.createShort')} icon="plus" compact onPress={() => router.push(ROUTES.eventNew)} />} />
      <View style={styles.titleBlock}>
        <Text variant="title" accessibilityRole="header">{t('common.shared.events')}</Text>
        <Text variant="caption" tone="muted">{formatDate(Date.now(), 'monthYear')}</Text>
      </View>
      <View style={styles.strip}>
        {week.map((cell) => {
          const on = cell.key === highlighted;
          const n = counts.get(cell.key) ?? 0;
          return (
            <Pressable
              key={cell.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={formatDate(cell.at, 'long')}
              onPress={() => setPicked(picked === cell.key ? null : cell.key)}
              style={[styles.day, { backgroundColor: on ? colors.text : colors.surface, borderColor: on ? colors.text : colors.border }]}
            >
              <Text variant="caption" style={{ color: on ? colors.background : colors.text, fontSize: 11, fontWeight: '600', opacity: 0.8 }}>{formatDate(cell.at, 'weekdayShort')}</Text>
              <Text variant="bodyStrong" style={{ color: on ? colors.background : colors.text, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{cell.day}</Text>
              <View style={[styles.dot, { backgroundColor: n > 0 ? (on ? colors.primary : colors.borderStrong) : 'transparent' }]} />
            </Pressable>
          );
        })}
      </View>
      <SearchField value={search} onChangeText={setSearch} placeholder={t('events.screen.search')} height={44} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ marginHorizontal: -20 }} contentInset={{ left: 20, right: 20 }}>
        <View style={{ width: 12 }} />
        {EVENT_TABS.map((id) => (
          <Chip key={id} label={TAB_LABEL[id]} selected={tab === id} onPress={() => setTab(id)} />
        ))}
        <View style={{ width: 12 }} />
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ marginHorizontal: -20, marginTop: -6 }}>
        <View style={{ width: 12 }} />
        <Chip label={t('events.screen.allCategories')} selected={category === null} onPress={() => setCategory(null)} />
        {EVENT_CATEGORIES.map((c) => (
          <Chip key={c} label={CATEGORY_LABEL[c]} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
        ))}
        <View style={{ width: 12 }} />
      </ScrollView>
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle={t('events.screen.emptyTitle')}
        emptyDescription={t(tab === 'invited' ? 'events.screen.emptyInvited' : tab === 'created' ? 'events.screen.emptyCreated' : 'events.screen.emptyDescription')}
        emptyIcon="calendar-outline"
      >
        {(events) => {
          const groups = groupByDay(events).filter((g) => picked === null || g.key === picked);
          if (groups.length === 0) return <Text variant="body" tone="secondary">{t('events.screen.emptyDescription')}</Text>;
          return (
            <View style={{ gap: 18 }}>
              {groups.map((g) => (
                <View key={g.key} style={styles.group}>
                  <Text variant="overline">{dayTitle(g.key, g.at)}</Text>
                  {g.events.map((e) => <EventCard key={e.id} event={e} />)}
                </View>
              ))}
            </View>
          );
        }}
      </QueryBoundary>
      {hasVenues ? (
        <Card>
          <View style={{ gap: 8 }}>
            <Text variant="subheading">{t('events.eventsScreen.liveVirtualPlace')}</Text>
            <Text variant="caption" tone="secondary">{t('events.eventsScreen.weddingsTrialsConcertsScreeningsHappen')}</Text>
            <Button label={t('events.eventsScreen.browseVirtualPlaces')} icon="building" variant="secondary" onPress={() => router.push(ROUTES.venues)} />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
