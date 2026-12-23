import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import type { Participant, RoomSnapshot } from '../engine/types';
import { personName } from '../labels';

import { ChipCoin, ChipPile } from './ChipCoin';
import { FreeChips } from './FreeChips';
import { chipPrizes, playsInPairs } from './engine';
import { useChipRoom, useChips } from './useChips';

/** How precious the chips of a table look: the first table white, the second silver, the third gold. */
export function useStakeRank(gameId: string, stake: number): number {
  const tables = useChips(gameId).data?.tables ?? [];
  const i = tables.findIndex((x) => x.stake === stake);
  return i >= 0 ? i : stake >= 500 ? 2 : stake >= 250 ? 1 : 0;
}

const playersOf = (snapshot: RoomSnapshot): Participant[] => snapshot.participants.filter((p) => p.role === 'player');

/** Who in the waiting room does not have the entry. */
export function useShortOfChips(snapshot: RoomSnapshot): ReadonlySet<string> {
  const people = playersOf(snapshot).map((p) => p.userId).sort().join();
  const q = useChipRoom(snapshot.room.id, snapshot.room.stake, people);
  return new Set(q.data?.short ?? []);
}

/** The pot of a chip table in its waiting room: what lies in the middle, the entry, who would get what, and who cannot pay. Nothing at a friendly table. */
export function StakeBanner({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { room } = snapshot;
  const rank = useStakeRank(room.gameId, room.stake);
  const short = useShortOfChips(snapshot);
  if (room.stake <= 0) return null;
  const players = playersOf(snapshot);
  const seats = Math.max(2, players.length, room.minPlayers);
  const prize = chipPrizes(room.stake, seats);
  const others = players.filter((p) => p.userId !== me && short.has(p.userId)).map((p) => personName(p.user));
  const iAmShort = me !== null && short.has(me);
  return (
    <View style={{ padding: 14, gap: 10, borderRadius: radius.xl, backgroundColor: colors.lobby }}>
      <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <ChipPile gameId={room.gameId} size={50} rank={rank} count={Math.min(5, Math.max(2, players.length))} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.onLobby }}>{t('chips.lobby.pot', { n: formatNumber(room.stake * players.length) })}</Text>
          <Text variant="caption" style={{ color: colors.onLobbyDim }}>
            {playsInPairs(room.settings, seats) ? t('chips.lobby.pairs', { stake: formatNumber(room.stake), prize: formatNumber(prize.pot) }) : prize.second > 0
              ? t('chips.lobby.many', { stake: formatNumber(room.stake), first: formatNumber(prize.first), second: formatNumber(prize.second) })
              : t('chips.lobby.two', { stake: formatNumber(room.stake) })}
          </Text>
        </View>
      </View>
      {iAmShort || others.length > 0 ? (
        <View style={{ gap: 8, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface }}>
          <Text variant="captionStrong">{iAmShort ? t('chips.lobby.shortMe') : t('chips.lobby.shortOther', { name: others.join(', ') })}</Text>
          {iAmShort ? <FreeChips gameId={room.gameId} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The entry of a room in a list or on a card: a small chip and the number. */
export function StakeTag({ gameId, stake, color }: { gameId: string; stake: number; color?: string }) {
  const t = useT();
  const { colors, radius } = useTheme();
  if (stake <= 0) return null;
  return (
    <View accessible accessibilityLabel={t('chips.lobby.entry', { n: formatNumber(stake) })} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, minHeight: 28, paddingLeft: 4, paddingRight: 10, borderRadius: radius.pill, backgroundColor: color ? 'transparent' : colors.surfaceSecondary }}>
      <ChipCoin gameId={gameId} size={21} />
      <Text variant="captionStrong" style={{ fontSize: 12, fontVariant: ['tabular-nums'], color: color ?? colors.text }}>{formatNumber(stake)}</Text>
    </View>
  );
}
