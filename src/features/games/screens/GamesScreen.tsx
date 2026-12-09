import { View } from 'react-native';

import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { GameCard } from '../components/GameCard';
import { usePopularGames } from '../hooks/useGames';

export function GamesScreen() {
  const query = usePopularGames();
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message="Demo catalogue. Playable games and matchmaking are not implemented yet." />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle="No games yet"
        emptyDescription="The game catalogue is empty."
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
