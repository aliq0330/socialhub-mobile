import { View } from 'react-native';

import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { GameCard } from '../components/GameCard';
import { usePopularGames } from '../hooks/useGames';
import { useT } from '@/core/i18n';

export function GamesScreen() {
  const t = useT();
  const query = usePopularGames();
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message={t('games.gamesScreen.demoCataloguePlayableGamesMatchmaking')} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle={t('common.shared.gamesYet')}
        emptyDescription={t('games.gamesScreen.gameCatalogueEmpty')}
        emptyIcon="game-controller-outline"
      >
        {(games) => (
          <View style={{ gap: 12 }}>
            {games.map((game) => (
              <GameCard key={game.id} game={game} fullWidth />
            ))}
          </View>
        )}
      </QueryBoundary>
    </Screen>
  );
}
