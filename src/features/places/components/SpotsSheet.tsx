import { useT } from '@/core/i18n';
import { GameThumb } from '@/features/games';
import { gameName } from '@/features/games/public';
import { ListGroup, ListRow, Sheet, Text } from '@/shared/components';

import type { Spot, Table } from '../engine/spots';

/** Every table or machine of the venue with what goes on at it. A tap leads there: on the chair, into the game that waits for a player, or to watch. */
export function SpotsSheet({ venue, spots, tables, visible, closed, onPick, onClose }: { venue: string; spots: readonly Spot[]; tables: readonly Table[]; visible: boolean; closed: boolean; onPick: (spot: Spot) => void; onClose: () => void }) {
  const t = useT();
  const at = (s: Spot) => tables.find((x) => x.spot === s.id);
  // where somebody waits first, then what runs, then the free ones
  const rank = (s: Spot) => (at(s)?.status === 'waiting' ? 0 : at(s) ? 1 : 2);
  const sorted = [...spots].sort((a, b) => rank(a) - rank(b));
  return (
    <Sheet scroll visible={visible} title={t(venue === 'cafe' ? 'places.tables.allTables' : 'places.tables.allMachines')} onClose={onClose} dim={false}>
      {closed ? <Text tone="secondary">{t('places.tables.closed')}</Text> : null}
      <ListGroup>
        {sorted.map((s) => {
          const x = at(s);
          const state = !x ? t('places.tables.empty', { count: s.players }) : x.status === 'waiting' ? t('places.tables.missing', { now: x.players.length, max: x.max }) : x.watching > 0 ? t('places.tables.liveWatching', { count: x.watching }) : t('places.tables.live');
          return <ListRow key={s.id} leading={<GameThumb gameId={s.game} size={48} />} title={gameName(s.game)} subtitle={state} disabled={closed && x?.status !== 'in_progress'} onPress={() => onPick(s)} />;
        })}
      </ListGroup>
    </Sheet>
  );
}
