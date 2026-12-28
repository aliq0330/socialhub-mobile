import { View } from 'react-native';

import { Avatar, Badge, ListItem } from '@/shared/components';
import { useT } from '@/core/i18n';

import { StakeTag } from '../chips/StakeBanner';
import type { GameRoom } from '../engine/types';
import { gameName } from '../labels';

/** An open room in a list. The press handler decides whether it joins or only opens the room. */
export function RoomRow({ room, onPress, actionLabel }: { room: GameRoom; onPress: () => void; actionLabel?: string }) {
  const t = useT();
  const host = room.host?.displayName || room.host?.username || '';
  return (
    <ListItem
      title={room.name}
      subtitle={`${gameName(room.gameId)} · ${t('games.home.roomPlayers', { count: room.players, max: room.maxPlayers })}${host ? ` · ${t('games.home.roomBy', { name: host })}` : ''}`}
      leading={<Avatar name={host || room.name} userId={room.hostId} uri={room.host?.avatarUrl ?? null} size={40} />}
      trailing={room.stake > 0 || actionLabel ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <StakeTag gameId={room.gameId} stake={room.stake} />
          {actionLabel ? <Badge label={actionLabel} tone="primary" /> : null}
        </View>
      ) : undefined}
      onPress={onPress}
    />
  );
}
