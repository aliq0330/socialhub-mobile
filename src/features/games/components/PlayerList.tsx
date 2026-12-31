import type { ComponentType } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Text } from '@/shared/components';

import type { Participant, RoomSnapshot } from '../engine/types';
import { useOpenPerson } from '../kit/talk/desk';
import { personName } from '../labels';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: 48 },
  body: { flex: 1, gap: t.spacing.xxs },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  actions: { alignItems: 'flex-end' as const, gap: t.spacing.xxs },
});

interface Props {
  people: Participant[];
  /** Null: the room belongs to nobody (a quick match). */
  hostId: string | null;
  me: string | null;
  canKick: boolean;
  onKick: (p: Participant) => void;
  /** The host may hand the room to another player (lobby). */
  onMakeHost?: (p: Participant) => void;
  /** The game's line under a name (racing: the car), with the room it reads from. */
  Tag?: ComponentType<{ snapshot: RoomSnapshot; userId: string }>;
  snapshot?: RoomSnapshot;
}

/** People in a lobby with their state. Online = seen by the server in the last 45 s. */
export function PlayerList({ people, hostId, me, canKick, onKick, onMakeHost, Tag, snapshot }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const open = useOpenPerson();
  return (
    <View>
      {people.map((p) => {
        const name = personName(p.user);
        const isHost = p.userId === hostId;
        return (
          <View key={p.userId} style={styles.row}>
            <Pressable disabled={!open} onPress={() => open?.(p.user)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('games.talk.person', { name })}>
              <Avatar name={name} userId={p.userId} uri={p.user?.avatarUrl ?? null} size={40} online={p.online} />
            </Pressable>
            <View style={styles.body}>
              <Text variant="bodyStrong" numberOfLines={1} onPress={open ? () => open(p.user) : undefined}>{name}</Text>
              {Tag && snapshot && p.role === 'player' ? <Tag snapshot={snapshot} userId={p.userId} /> : null}
              <View style={styles.badges}>
                {isHost ? <Badge label={t('games.lobby.host')} tone="primary" icon="star" /> : null}
                {p.userId === me ? <Badge label={t('games.lobby.you')} /> : null}
                {p.role === 'spectator' ? <Badge label={t('games.lobby.spectator')} icon="eye-outline" /> : null}
                {p.role === 'player' && !isHost ? (p.isReady ? <Badge label={t('games.lobby.ready')} tone="primary" icon="checkmark-circle" /> : <Badge label={t('games.lobby.notReady')} tone="warning" />) : null}
                {!p.online ? <Badge label={t('games.lobby.offline')} tone="danger" icon="cloud-offline-outline" /> : null}
              </View>
            </View>
            {canKick && p.userId !== me ? (
              <View style={styles.actions}>
                {onMakeHost && p.role === 'player' ? <Button label={t('games.lobby.makeHost')} variant="ghost" compact onPress={() => onMakeHost(p)} /> : null}
                <Button label={t('games.lobby.kick')} variant="ghost" compact onPress={() => onKick(p)} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
