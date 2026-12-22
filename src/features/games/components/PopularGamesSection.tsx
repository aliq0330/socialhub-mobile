import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { venueCardArt } from '@/core/venueArt';
import { useOkeyWaiting } from '@/features/okey';
import { ImageTile, SectionHeader } from '@/shared/components';

import { homeSections } from '../engine/discovery';
import { useGameCatalog } from '../hooks/gameQueries';
import { gameTexts } from '../labels';

/** Home contribution: "play together" — Okey and the most played catalogue game, side by side. */
export function PopularGamesSection() {
  const t = useT();
  const catalog = useGameCatalog();
  const waiting = useOkeyWaiting();
  const games = catalog.data ?? [];
  const sections = homeSections(games);
  const game = sections.popular[0] ?? sections.featured[0];
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('home.games.title')} actionLabel={t('home.links.all')} onActionPress={() => router.navigate(ROUTES.games)} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <ImageTile
          style={{ flex: 1 }}
          source={venueCardArt('game-arcade')}
          height={130}
          radius={20}
          title={t('okey.card.title')}
          subtitle={waiting ? t('games.home.waiting', { count: waiting }) : t('games.home.okeyModes')}
          onPress={() => router.push(ROUTES.okey)}
        />
        {game ? (
          <ImageTile
            style={{ flex: 1 }}
            source={venueCardArt('shopping-mall')}
            height={130}
            radius={20}
            title={gameTexts(game.id).name}
            subtitle={game.openRooms > 0 ? t('games.home.waiting', { count: game.openRooms }) : t('games.home.openRoom')}
            onPress={() => router.push(ROUTES.gameDetail(game.id))}
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}
      </View>
    </View>
  );
}
