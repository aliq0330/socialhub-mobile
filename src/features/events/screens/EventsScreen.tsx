import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, Chip, Notice, QueryBoundary, Screen, Text, TextField } from '@/shared/components';

import { AgendaView } from '../components/AgendaView';
import { EventCard } from '../components/EventCard';
import { EVENT_CATEGORIES, EVENT_TABS, type EventCategory, type EventTab } from '../engine/types';
import { useDiscoverEvents } from '../hooks/eventQueries';
import { CATEGORY_LABEL, TAB_LABEL } from '../labels';
import { eventsService } from '../services';

type View_ = 'list' | 'agenda';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  chips: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingVertical: t.spacing.xs },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
});

export function EventsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const hasVenues = useIsModuleAvailable('venues');
  const [tab, setTab] = useState<EventTab>('upcoming');
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [view, setView] = useState<View_>('list');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search), 350);
    return () => clearTimeout(id);
  }, [search]);
  const query = useDiscoverEvents(tab, category, debounced);

  if (eventsService.source === 'unavailable') {
    return (
      <Screen>
        <Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} />
      </Screen>
    );
  }

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={styles.gap}>
        <Button label={t('events.screen.create')} icon="add-circle-outline" onPress={() => router.push(ROUTES.eventNew)} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {EVENT_TABS.map((id) => (
            <Chip key={id} label={TAB_LABEL[id]} selected={tab === id} onPress={() => setTab(id)} />
          ))}
        </ScrollView>
        <TextField label={t('events.screen.search')} value={search} onChangeText={setSearch} maxLength={60} returnKeyType="search" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label={t('events.screen.allCategories')} selected={category === null} onPress={() => setCategory(null)} />
          {EVENT_CATEGORIES.map((c) => (
            <Chip key={c} label={CATEGORY_LABEL[c]} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
          ))}
        </ScrollView>
        <View style={styles.row}>
          <Chip label={t('events.screen.list')} icon="list" selected={view === 'list'} onPress={() => setView('list')} />
          <Chip label={t('events.screen.agenda')} icon="calendar" selected={view === 'agenda'} onPress={() => setView('agenda')} />
        </View>
        <QueryBoundary
          query={query}
          loadingLayout="list"
          emptyTitle={t('events.screen.emptyTitle')}
          emptyDescription={t(tab === 'invited' ? 'events.screen.emptyInvited' : tab === 'created' ? 'events.screen.emptyCreated' : 'events.screen.emptyDescription')}
          emptyIcon="calendar-outline"
        >
          {(events) => (view === 'agenda' ? <AgendaView events={events} /> : <View style={{ gap: 12 }}>{events.map((e) => <EventCard key={e.id} event={e} fullWidth />)}</View>)}
        </QueryBoundary>
        {hasVenues ? (
          <Card>
            <View style={{ gap: 8 }}>
              <Text variant="subheading">{t('events.eventsScreen.liveVirtualPlace')}</Text>
              <Text variant="caption" tone="secondary">
                {t('events.eventsScreen.weddingsTrialsConcertsScreeningsHappen')}
              </Text>
              <Button label={t('events.eventsScreen.browseVirtualPlaces')} icon="business" variant="secondary" onPress={() => router.push(ROUTES.venues)} />
            </View>
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}
