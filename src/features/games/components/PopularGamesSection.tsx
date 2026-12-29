import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { SectionHeader } from '@/shared/components';

import { notChatOnly } from '../chat/engine/kinds';
import { NO_ROWS, useOffered } from '../hooks/offered';
import { homeSections } from '../engine/discovery';
import { useGameCatalog } from '../hooks/gameQueries';
import { gameTexts } from '../labels';

import { GameCard } from './Covers';

/** Home contribution: "play together": the four games people play most, as the bright cards of the games page. */
export function PopularGamesSection() {
  const t = useT();
  const catalog = useGameCatalog();
  const sections = homeSections(useOffered(catalog.data ?? NO_ROWS).filter(notChatOnly));
  const seen = new Set<string>();
  const games = [...sections.popular, ...sections.featured, ...sections.multiplayer].filter((g) => !seen.has(g.id) && seen.add(g.id)).slice(0, 4);
  const cards = games.map((g) => ({ id: g.id, title: gameTexts(g.id).name, subtitle: g.openRooms > 0 ? t('games.home.waiting', { count: g.openRooms }) : t('games.home.openRoom'), open: () => router.push(ROUTES.gameDetail(g.id)) }));
  return (
    <View style={{ gap: 6 }}>
      <SectionHeader flush title={t('home.games.title')} actionLabel={t('home.links.all')} onActionPress={() => router.navigate(ROUTES.games)} />
      {[cards.slice(0, 2), cards.slice(2)].filter((row) => row.length > 0).map((row) => (
        <View key={row[0]!.id} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((c) => <GameCard key={c.id} gameId={c.id} title={c.title} subtitle={c.subtitle} onPress={c.open} />)}
        </View>
      ))}
    </View>
  );
}
