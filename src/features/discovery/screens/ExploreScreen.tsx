import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Chip, EmptyState, Icon, QueryBoundary, Screen, SectionHeader } from '@/shared/components';
import { formatCount } from '@/shared/utils';

import { CategoryTile } from '../components/CategoryTile';
import { useAvailableCategories, useTrendingTopics } from '../hooks/useDiscovery';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  search: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
    paddingHorizontal: t.spacing.md,
    height: 48,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  input: { flex: 1, color: t.colors.text, fontSize: 16, height: '100%' as const },
  list: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

export function ExploreScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [term, setTerm] = useState('');
  const categories = useAvailableCategories();
  const trending = useTrendingTopics();

  const needle = term.trim().toLowerCase();
  const filteredCategories = useMemo(
    () =>
      needle
        ? categories.filter((c) => `${c.title} ${c.description}`.toLowerCase().includes(needle))
        : categories,
    [categories, needle],
  );

  return (
    <Screen
      title={t('common.shared.explore')}
      subtitle={t('explore.exploreScreen.findRoomsGamesPeople')}
      safeTop
      refreshing={trending.isRefetching}
      onRefresh={() => void trending.refetch()}
    >
      <View style={styles.search}>
        <Icon name="search" size={18} tone="muted" />
        <TextInput
          value={term}
          onChangeText={setTerm}
          placeholder={t('explore.exploreScreen.searchCategoriesTopics')}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel={t('explore.exploreScreen.searchCategoriesTopics')}
        />
      </View>

      <View>
        <SectionHeader title={t('explore.exploreScreen.browse')} />
        {filteredCategories.length === 0 ? (
          <EmptyState
            icon="search-outline"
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
        <QueryBoundary
          query={trending}
          loadingLayout="list"
          loadingCount={1}
          emptyTitle={t('explore.exploreScreen.nothingTrending')}
          emptyIcon="trending-up-outline"
        >
          {(topics) => (
            <View style={styles.chips}>
              {topics
                .filter((t) => !needle || t.label.toLowerCase().includes(needle))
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
