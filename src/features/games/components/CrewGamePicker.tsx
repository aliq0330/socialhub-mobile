import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { ListGroup, ListRow, SearchField, Sheet, Text } from '@/shared/components';

import { crewFit, crewGames, crewRange, type Crew } from '../engine/crews';
import { onShelf, shelved, type Shelf } from '../engine/shelves';
import type { GameManifest } from '../engine/types';
import { SHELF_LABEL, gameName } from '../labels';
import { GameThumb } from './Covers';
import { ShelfChips } from './GameShelves';

const key = (text: string) => text.toLocaleLowerCase('tr');

/** The games for a group, shelf after shelf. The leader chooses, the others say what they would like; a game that does not suit the number of people is dim and says why. */
export function CrewGamePicker({ visible, crew, games, leads, onPick, onClose }: { visible: boolean; crew: Crew; games: readonly GameManifest[]; leads: boolean; onPick: (gameId: string) => void; onClose: () => void }) {
  const t = useT();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [search, setSearch] = useState('');
  const people = crew.members.length;
  const all = crewGames(games).filter((g) => key(gameName(g.id)).includes(key(search.trim())));
  const groups = shelf ? [{ shelf, games: onShelf(all, shelf) }].filter((s) => s.games.length > 0) : shelved(all);
  const line = (g: GameManifest) => {
    const fit = crewFit(g, people);
    const [from, to] = crewRange(g);
    const why = fit === 'few' ? t('games.group.needs', { count: from }) : fit === 'many' ? t('games.group.atMost', { count: to }) : g.crew ? t('games.group.asTeam') : t('games.group.among');
    const wishes = crew.members.filter((m) => m.wish === g.id).length;
    return wishes > 0 ? `${why} · ${t('games.group.wishes', { count: wishes })}` : why;
  };
  return (
    <Sheet scroll visible={visible} title={leads ? t('games.group.pick') : t('games.group.suggest')} onClose={onClose}>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        <SearchField value={search} onChangeText={setSearch} placeholder={t('games.home.searchPlaceholder')} />
        <ShelfChips games={crewGames(games)} first={t('games.home.allCategories')} value={shelf} onChange={setShelf} />
        {groups.length === 0 ? <Text variant="body" tone="secondary">{t('games.home.noMatch')}</Text> : null}
        {groups.map((s) => (
          <ListGroup key={s.shelf} title={SHELF_LABEL[s.shelf]}>
            {s.games.map((g) => (
              <ListRow
                key={g.id}
                leading={<GameThumb gameId={g.id} size={44} />}
                title={gameName(g.id)}
                subtitle={line(g)}
                // what does not fit now can still be suggested: somebody may join
                disabled={leads && crewFit(g, people) !== null}
                onPress={() => onPick(g.id)}
              />
            ))}
          </ListGroup>
        ))}
      </View>
    </Sheet>
  );
}
