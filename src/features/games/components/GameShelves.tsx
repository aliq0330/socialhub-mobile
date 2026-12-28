import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Text } from '@/shared/components';

import { featuredGames } from '../engine/discovery';
import { onShelf, shelved, type Shelf } from '../engine/shelves';
import type { GameManifest } from '../engine/types';
import { SHELF_LABEL, gameName } from '../labels';
import { GameCard } from './Covers';

type Listed = Pick<GameManifest, 'id' | 'minPlayers' | 'maxPlayers'>;

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 12 },
  heading: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 12, marginTop: 6 },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  half: { flex: 1 },
});

/** The filter row: the featured games, then one chip for each shelf that has games. */
export function ShelfChips({ games, first, value, onChange }: { games: readonly Listed[]; /** The chip for "no shelf". */ first: string; value: Shelf | null; onChange: (shelf: Shelf | null) => void }) {
  const styles = useStyles(createStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
      <Chip label={first} selected={value === null} onPress={() => onChange(null)} />
      {shelved(games).map(({ shelf }) => <Chip key={shelf} label={SHELF_LABEL[shelf]} selected={value === shelf} onPress={() => onChange(shelf)} />)}
    </ScrollView>
  );
}

/** Every game as a bright card: the featured ones, one shelf, or all of them shelf after shelf. */
export function GameShelves({ games, popular, onShelfChange }: { games: readonly Listed[]; /** The game played most this week. */ popular?: string; onShelfChange?: (what: Shelf | 'all' | null) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [what, setWhat] = useState<Shelf | 'all' | null>(null);
  const show = (next: Shelf | 'all' | null) => { setWhat(next); onShelfChange?.(next); };
  const people = (g: Listed) => t('games.home.people', { range: g.minPlayers === g.maxPlayers ? String(g.minPlayers) : `${g.minPlayers}–${g.maxPlayers}` });
  const grid = (list: readonly Listed[]) =>
    Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => list.slice(i * 2, i * 2 + 2)).map((row) => (
      <View key={row[0]!.id} style={styles.row}>
        {row.map((g) => <GameCard key={g.id} gameId={g.id} title={gameName(g.id)} subtitle={people(g)} tag={g.id === popular ? t('games.home.popular') : undefined} onPress={() => router.push(ROUTES.gameDetail(g.id))} />)}
        {row.length === 1 ? <View style={styles.half} /> : null}
      </View>
    ));
  const heading = (title: string, count: number) => (
    <View style={styles.heading}>
      <Text variant="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</Text>
      <Text variant="captionStrong" tone="accent">{t('games.home.gameCount', { count })}</Text>
    </View>
  );
  const one = what && what !== 'all' ? onShelf(games, what) : null;
  return (
    <>
      {what === 'all' ? null : heading(one ? SHELF_LABEL[what as Shelf] : t('games.home.featured'), one ? one.length : games.length)}
      <ShelfChips games={games} first={t('games.home.featuredChip')} value={what === 'all' ? null : what} onChange={show} />
      {what === 'all' ? shelved(games).map((s) => (
        <View key={s.shelf} style={{ gap: 14 }}>
          {heading(SHELF_LABEL[s.shelf], s.games.length)}
          {grid(s.games)}
        </View>
      )) : grid(one ?? featuredGames(games, popular))}
      <Button label={what === 'all' ? t('games.home.fewer') : t('games.home.showAll', { count: games.length })} variant="secondary" onPress={() => show(what === 'all' ? null : 'all')} />
    </>
  );
}
