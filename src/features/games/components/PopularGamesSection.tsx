import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { homeSections } from '../engine/discovery';
import { useGameCatalog } from '../hooks/gameQueries';

import { GameTile } from './GameTile';

/** Home-page strip: the games of the server catalogue, most played first. */
export function PopularGamesSection() {
  const t = useT();
  const query = useGameCatalog();
  const sorted = {
    ...query,
    data: query.data ? (() => {
      const s = homeSections(query.data);
      return [...s.popular, ...s.featured.filter((g) => !s.popular.includes(g)), ...query.data.filter((g) => !s.popular.includes(g) && !s.featured.includes(g))];
    })() : undefined,
  };
  return (
    <View>
      <SectionHeader
        title={t('games.popularGamesSection.popularGames')}
        subtitle={t('games.popularGamesSection.mostPlayedWeek')}
        actionLabel={t('common.shared.seeAll')}
        onActionPress={() => router.push(ROUTES.games)}
      />
      <QueryBoundary
        query={sorted}
        emptyTitle={t('common.shared.gamesYet')}
        emptyDescription={t('games.popularGamesSection.gamesListedHere')}
        emptyIcon="game-controller-outline"
      >
        {(games) => <HorizontalList data={games} keyExtractor={(g) => g.id} renderItem={(game) => <GameTile game={game} />} />}
      </QueryBoundary>
    </View>
  );
}
