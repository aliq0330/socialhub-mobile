import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { ChatMessageCardProps } from '@/features/chat/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text, type IconName } from '@/shared/components';

import { GAME_MANIFESTS } from '../engine/catalog';
import type { ChatInviteState } from '../engine/types';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gameName, inviteStateLabel } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  card: { gap: t.spacing.sm, minWidth: 220, maxWidth: 280 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  grow: { flex: 1, flexShrink: 1 },
});

/**
 * A game room shared in a chat, drawn inside the message bubble (chat's `chat.messageCard` extension). Everything shown comes
 * from `game_chat_invite`, which checks that I can read this chat and applies the room rules for me; the room id in the
 * message alone opens nothing. Joining goes through `game_join_from_chat` (server checks again, under the room lock).
 */
export function GameInviteCard({ messageId, gameId, mine }: ChatMessageCardProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const client = useQueryClient();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tone = mine ? 'onPrimary' : 'primary';
  const sub = mine ? 'onPrimary' : 'secondary';
  const card = useQuery({
    queryKey: [...gameKeys.all, 'chat-invite', messageId],
    queryFn: async () => unwrap(await gamesService.chatInvite(messageId)),
    enabled: gamesService.source !== 'unavailable',
    staleTime: 10_000,
    refetchInterval: 30_000,
  });

  const c = card.data;
  const icon = (GAME_MANIFESTS.find((m) => m.id === (c?.gameId ?? gameId))?.icon ?? 'game-controller-outline') as IconName;
  const sender = c?.sender?.displayName || c?.sender?.username || '';
  const state: ChatInviteState | null = c?.state ?? null;

  const join = async () => {
    if (state === 'joined' && c?.roomId) {
      router.push(ROUTES.gameRoom(c.roomId));
      return;
    }
    setBusy(true);
    setError(null);
    const r = await gamesService.joinFromChat(messageId);
    setBusy(false);
    void client.invalidateQueries({ queryKey: gameKeys.all });
    if (r.ok) router.push(ROUTES.gameRoom(r.value));
    else setError(r.error.message);
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Icon name={icon} size={26} tone="accent" color={mine ? colors.onPrimary : undefined} />
        <View style={styles.grow}>
          <Text variant="captionStrong" tone={sub} numberOfLines={1}>{t('games.chatInvite.title', { game: gameName(c?.gameId ?? gameId) })}</Text>
          <Text variant="bodyStrong" tone={tone} numberOfLines={2}>{c?.roomName ?? t('games.chatInvite.loading')}</Text>
        </View>
      </View>
      {c && c.state !== 'unavailable' ? (
        <Text variant="caption" tone={sub}>
          {mine ? t('games.chatInvite.byYou', { players: c.players, max: c.maxPlayers }) : t('games.chatInvite.by', { name: sender, players: c.players, max: c.maxPlayers })}
        </Text>
      ) : null}
      {state && state !== 'open' && state !== 'joined' ? <Text variant="caption" tone={sub}>{inviteStateLabel(state)}</Text> : null}
      {card.isError ? <Text variant="caption" tone={sub}>{card.error instanceof Error ? card.error.message : t('games.errors.unknown')}</Text> : null}
      {error ? <Text variant="caption" tone={mine ? 'onPrimary' : 'danger'}>{error}</Text> : null}
      {state === 'open' || state === 'joined' ? (
        <Button
          label={state === 'joined' ? t('games.chatInvite.open') : t('games.chatInvite.join')}
          icon={state === 'joined' ? 'arrow-forward' : 'enter-outline'}
          compact
          variant={mine ? 'secondary' : 'primary'}
          loading={busy}
          onPress={() => void join()}
        />
      ) : null}
    </View>
  );
}
