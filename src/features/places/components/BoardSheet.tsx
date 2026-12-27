import { useState } from 'react';

import { useT } from '@/core/i18n';
import { BoardList, gameName } from '@/features/games/public';
import { Chip, EmptyState, HorizontalList, Segmented, Sheet, Text } from '@/shared/components';

import type { GameBoard } from '../engine/spots';
import { recordText } from '../labels';

/** The best of the venue: most wins this week (café), best score or time of a machine (arcade). */
export function BoardSheet({ venue, boards, visible, onClose, meId }: { venue: string; boards: readonly GameBoard[]; visible: boolean; onClose: () => void; meId: string }) {
  const t = useT();
  const [game, setGame] = useState<string | null>(null);
  const b = boards.find((x) => x.game === game) ?? boards[0];
  return (
    <Sheet scroll visible={visible} title={t(venue === 'cafe' ? 'places.board.title' : 'places.board.records')} onClose={onClose} dim={false} minHeight={420}>
      {boards.length > 3 ? (
        <HorizontalList data={boards} keyExtractor={(x) => x.game} renderItem={(x) => <Chip label={gameName(x.game)} selected={x.game === b?.game} onPress={() => setGame(x.game)} />} />
      ) : boards.length > 1 ? (
        <Segmented value={b?.game ?? ''} onChange={setGame} options={boards.map((x) => ({ value: x.game, label: gameName(x.game) }))} />
      ) : null}
      {b ? <Text variant="caption" tone="secondary">{t(`places.board.metric.${b.metric}`)}</Text> : null}
      {b && b.rows.length > 0 ? (
        <BoardList rows={b.rows.map((r, i) => ({ userId: r.id, rank: i + 1, name: r.name, avatarUrl: r.avatarUrl, isMe: r.id === meId, value: recordText(b.metric, r.value) }))} />
      ) : (
        <EmptyState icon="trophy" title={t('places.board.empty')} description={t('places.board.emptyHint')} />
      )}
      {b?.mine && !b.rows.some((r) => r.id === meId) ? <Text variant="bodyStrong">{t('places.board.mine', { rank: b.mine.rank, value: recordText(b.metric, b.mine.value) })}</Text> : null}
    </Sheet>
  );
}
