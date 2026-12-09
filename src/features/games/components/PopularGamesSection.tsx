import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { usePopularGames } from '../hooks/useGames';

import { GameCard } from './GameCard';

export function PopularGamesSection() {
  const query = usePopularGames();
  return (
    <View>
      <SectionHeader
        title="Popular games"
        subtitle="Most played this week"
        actionLabel="See all"
        onActionPress={() => router.push(ROUTES.games)}
      />
      <QueryBoundary
        query={query}
        emptyTitle="No games yet"
        emptyDescription="Games will be listed here."
        emptyIcon="game-controller-outline"
      >
        {(games) => (
          <HorizontalList data={games} keyExtractor={(g) => g.id} renderItem={(game) => <GameCard game={game} />} />
        )}
      </QueryBoundary>
    </View>
  );
}
