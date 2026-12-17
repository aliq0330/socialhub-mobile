import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Chip, EarthTile, EmptyState, QueryBoundary, Screen, SearchField, SectionHeader, type IconName } from '@/shared/components';
import { formatCount } from '@/shared/utils';

import { CategoryTile } from '../components/CategoryTile';
import { useAvailableCategories, useTrendingTopics } from '../hooks/useDiscovery';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  list: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  bleedContent: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  tiles: { paddingHorizontal: t.layout.screenPadding, gap: 12 },
});

export function ExploreScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const categories = useAvailableCategories();
  const trending = useTrendingTopics();
  const venues = useVenueTypes();
  const venuesOn = useIsModuleAvailable('venues');

  const needle = term.trim().toLowerCase();
  const filteredCategories = useMemo(
    () =>
      categories
        .filter((c) => !selected || c.id === selected)
        .filter((c) => !needle || `${c.title} ${c.description}`.toLowerCase().includes(needle)),
    [categories, needle, selected],
  );
  const shownVenues = useMemo(
    () => (needle ? venues.filter((v) => `${v.definition.name} ${v.definition.visual.tagline}`.toLowerCase().includes(needle)) : venues),
    [venues, needle],
  );
  const feature = venuesOn && !needle && !selected ? (venues.find((v) => v.definition.featured) ?? venues[0]) : undefined;

  return (
    <Screen title={t('common.shared.explore')} safeTop refreshing={trending.isRefetching} onRefresh={() => void trending.refetch()}>
      <SearchField value={term} onChangeText={setTerm} placeholder={t('explore.exploreScreen.searchCategoriesTopics')} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.bleedContent}>
        <Chip label={t('explore.exploreScreen.all')} selected={selected === null} onPress={() => setSelected(null)} />
        {categories.map((c) => (
          <Chip key={c.id} label={c.title} selected={selected === c.id} onPress={() => setSelected(selected === c.id ? null : c.id)} />
        ))}
      </ScrollView>

      {feature ? (
        <EarthTile
          color={colors.accents[feature.definition.visual.accent % colors.accents.length] ?? colors.primary}
          icon={feature.definition.visual.icon as IconName}
          title={feature.definition.name}
          subtitle={feature.definition.visual.tagline}
          height={220}
          onPress={() => router.push(ROUTES.worldVenue(feature.definition.id))}
        />
      ) : null}

      {venuesOn && !selected && shownVenues.length > 0 ? (
        <View>
          <SectionHeader title={t('common.shared.virtualPlaces')} actionLabel={t('explore.exploreScreen.venueCount', { count: venues.length })} onActionPress={() => router.push(ROUTES.world)} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.tiles}>
            {shownVenues.map((v) => (
              <EarthTile
                key={v.definition.id}
                color={colors.accents[v.definition.visual.accent % colors.accents.length] ?? colors.primary}
                icon={v.definition.visual.icon as IconName}
                title={v.definition.name}
                subtitle={v.definition.visual.tagline}
                width={132}
                height={168}
                onPress={() => router.push(ROUTES.worldVenue(v.definition.id))}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View>
        <SectionHeader title={t('explore.exploreScreen.browse')} />
        {filteredCategories.length === 0 ? (
          <EmptyState
            icon="search"
            title={t('explore.exploreScreen.matchingCategories')}
            description={needle ? t('explore.exploreScreen.nothingMatches', { query: term.trim() }) : t('explore.exploreScreen.discoveryCategoriesEnabled')}
          />
        ) : (
          <View style={styles.list}>
            {filteredCategories.map((category) => (
              <CategoryTile key={category.id} category={category} />
            ))}
          </View>
        )}
      </View>

      <View>
        <SectionHeader title={t('explore.exploreScreen.trendingTopics')} subtitle={t('explore.exploreScreen.demoData')} />
        <QueryBoundary query={trending} loadingLayout="list" loadingCount={1} emptyTitle={t('explore.exploreScreen.nothingTrending')} emptyIcon="trending-up">
          {(topics) => (
            <View style={styles.chips}>
              {topics
                .filter((tp) => !needle || tp.label.toLowerCase().includes(needle))
                .map((topic) => (
                  <Chip key={topic.id} label={`${topic.label} · ${formatCount(topic.postCount)}`} />
                ))}
            </View>
          )}
        </QueryBoundary>
      </View>
    </Screen>
  );
}
