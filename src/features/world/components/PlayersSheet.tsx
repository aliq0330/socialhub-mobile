import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useFriends } from '@/features/friends';
import { Avatar, Badge, Button, IconButton, ListGroup, ListRow, LoadMore, Notice, Text } from '@/shared/components';

import type { PlayerInfo } from '../engine/types';

import { Sheet } from './Sheet';

const createStyles = (_t: Theme) => ({ list: { maxHeight: 300, flexGrow: 0, flexShrink: 1 } });

export type PlayerDoing = 'sitting' | 'walking' | 'standing' | 'away';

interface Props {
  visible: boolean;
  onClose: () => void;
  players: readonly PlayerInfo[];
  meId: string;
  /** What each other person is doing right now. */
  doing: Readonly<Record<string, PlayerDoing>>;
  onSelect: (userId: string) => void;
  /** Host and moderators may call friends in; undefined otherwise. Returns an error message or null. */
  onInvite?: (userId: string) => Promise<string | null>;
  /** Copies a link to this room. Returns the message to show. */
  onCopyLink: () => Promise<string>;
}

/** Everyone in the room: tap the dots for a person's card; call friends in or copy the room link. */
export function PlayersSheet({ visible, onClose, players, meId, doing, onSelect, onInvite, onCopyLink }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [inviting, setInviting] = useState(false);
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const friends = useFriends();
  const here = new Set(players.map((p) => p.userId));
  const DOING = { sitting: t('multiplayer.playersSheet.sitting'), walking: t('multiplayer.playersSheet.walking'), standing: t('multiplayer.playersSheet.standing'), away: t('multiplayer.playersSheet.away') };
  const close = () => {
    setInviting(false);
    setMessage(null);
    onClose();
  };

  return (
    <Sheet visible={visible} title={t('multiplayer.playersSheet.title', { count: players.length })} onClose={close} minHeight={500}>
      <ScrollView style={styles.list}>
        {inviting ? (
          <ListGroup>
            {(friends.data ?? []).map((f) => {
              const name = f.displayName ?? f.username;
              return (
                <ListRow
                  key={f.userId}
                  leading={<Avatar name={name} userId={f.userId} uri={f.avatarUrl} size={44} />}
                  title={name}
                  subtitle={`@${f.username}`}
                  trailing={
                    here.has(f.userId) ? (
                      <Badge label={t('multiplayer.playersSheet.here')} />
                    ) : sent.has(f.userId) ? (
                      <Badge label={t('multiplayer.playersSheet.called')} tone="primary" />
                    ) : (
                      <Button
                        label={t('multiplayer.playersSheet.call')}
                        compact
                        onPress={() =>
                          void onInvite?.(f.userId).then((error) => {
                            if (error) return setMessage(error);
                            setSent((s) => new Set([...s, f.userId]));
                          })
                        }
                      />
                    )
                  }
                />
              );
            })}
          </ListGroup>
        ) : (
          <ListGroup>
            {players.map((p) => {
              const mine = p.userId === meId;
              return (
                <ListRow
                  key={p.userId}
                  leading={<Avatar name={p.displayName} userId={p.userId} uri={p.avatarUrl} size={44} />}
                  title={p.displayName}
                  subtitle={mine ? (p.isHost ? t('multiplayer.playersSheet.youHost') : t('multiplayer.playersSheet.youSelf')) : DOING[doing[p.userId] ?? 'standing']}
                  trailing={
                    mine ? (
                      p.isHost ? <Badge label={t('common.shared.host')} /> : undefined
                    ) : (
                      <IconButton icon="more" label={t('multiplayer.playersSheet.options', { name: p.displayName })} onPress={() => onSelect(p.userId)} />
                    )
                  }
                />
              );
            })}
          </ListGroup>
        )}
        {inviting ? <LoadMore query={friends} compact /> : null}
        {inviting && friends.data?.length === 0 ? <Text tone="muted">{t('multiplayer.playersSheet.noFriends')}</Text> : null}
      </ScrollView>
      {message ? <Notice tone="info" message={message} /> : null}
      <View style={{ gap: 10 }}>
        {onInvite ? <Button label={inviting ? t('multiplayer.playersSheet.backToRoom') : t('multiplayer.playersSheet.callFriends')} icon={inviting ? undefined : 'plus'} onPress={() => setInviting((v) => !v)} /> : null}
        <Button label={t('multiplayer.playersSheet.copyLink')} icon="copy" variant="secondary" onPress={() => void onCopyLink().then(setMessage)} />
      </View>
    </Sheet>
  );
}
