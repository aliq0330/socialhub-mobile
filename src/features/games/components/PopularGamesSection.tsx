import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { QueryBoundary, SectionHeader } from '@/shared/components';

import { homeSections } from '../engine/discovery';
import { useGameCatalog } from '../hooks/gameQueries';

import { GameTile } from './GameTile';

/** Home contribution: two game cards side by side, most played first. */
export function PopularGamesSection() {
  const t = useT();
  const query = useGameCatalog();
  const sorted = {
    ...query,
    data: query.data ? (() => {
      const s = homeSections(query.data);
      return [...s.popular, ...s.featured.filter((g) => !s.popular.includes(g)), ...query.data.filter((g) => !s.popular.includes(g) && !s.featured.includes(g))].slice(0, 2);
    })() : undefined,
  };
  return (
    <View>
      <SectionHeader title={t('home.games.title')} actionLabel={t('common.shared.games')} onActionPress={() => router.push(ROUTES.games)} />
      <QueryBoundary query={sorted} loadingLayout="list" loadingCount={1} emptyTitle={t('common.shared.gamesYet')} emptyDescription={t('games.popularGamesSection.gamesListedHere')} emptyIcon="gamepad">
        {(games) => (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {games.map((game) => (
              <GameTile key={game.id} game={game} fullWidth variant="card" />
            ))}
          </View>
        )}
      </QueryBoundary>
    </View>
  );
}
