import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { usePopularGames } from '../hooks/useGames';

import { GameCard } from './GameCard';
import { useT } from '@/core/i18n';

export function PopularGamesSection() {
  const t = useT();
  const query = usePopularGames();
  return (
    <View>
      <SectionHeader
        title={t('games.popularGamesSection.popularGames')}
        subtitle={t('games.popularGamesSection.mostPlayedWeek')}
        actionLabel={t('common.shared.seeAll')}
        onActionPress={() => router.push(ROUTES.games)}
      />
      <QueryBoundary
        query={query}
        emptyTitle={t('common.shared.gamesYet')}
        emptyDescription={t('games.popularGamesSection.gamesListedHere')}
        emptyIcon="game-controller-outline"
      >
        {(games) => (
          <HorizontalList data={games} keyExtractor={(g) => g.id} renderItem={(game) => <GameCard game={game} />} />
        )}
      </QueryBoundary>
    </View>
  );
}
