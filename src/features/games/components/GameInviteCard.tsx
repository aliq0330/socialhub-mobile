import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { ChatMessageCardProps } from '@/features/chat/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StakeTag } from '../chips/StakeBanner';
import type { ChatInviteState } from '../engine/types';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gameName, inviteStateLabel } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  card: { width: 236, borderRadius: 18, overflow: 'hidden' as const, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  head: { height: 70, backgroundColor: t.colors.lobby, paddingVertical: 12, paddingHorizontal: 14, justifyContent: 'flex-end' as const },
  foot: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 10, paddingHorizontal: 14 },
  grow: { flex: 1, flexShrink: 1 },
});

/**
 * A game room shared in a chat, drawn inside the message bubble (chat's `chat.messageCard` extension). Everything shown comes
 * from `game_chat_invite`, which checks that I can read this chat and applies the room rules for me; the room id in the
 * message alone opens nothing. Joining goes through `game_join_from_chat` (server checks again, under the room lock).
 */
export function GameInviteCard({ messageId, gameId }: ChatMessageCardProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const client = useQueryClient();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = useQuery({
    queryKey: [...gameKeys.all, 'chat-invite', messageId],
    queryFn: async () => unwrap(await gamesService.chatInvite(messageId)),
    enabled: gamesService.source !== 'unavailable',
    staleTime: 10_000,
    refetchInterval: 30_000,
  });

  const c = card.data;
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
        {c && c.stake > 0 ? <View style={{ position: 'absolute', right: 10, top: 8 }}><StakeTag gameId={c.gameId ?? gameId} stake={c.stake} color={colors.onLobby} /></View> : null}
        <Text variant="overline" style={{ color: colors.onLobbyDim }}>{t('games.chatInvite.overline')}</Text>
        <Text variant="subheading" numberOfLines={1} style={{ color: colors.onLobby, fontSize: 16, fontWeight: '600' }}>
          {c ? t('games.chatInvite.headline', { game: gameName(c.gameId ?? gameId), players: c.players, max: c.maxPlayers }) : t('games.chatInvite.loading')}
        </Text>
      </View>
      <View style={styles.foot}>
        <Text variant="caption" tone="secondary" style={styles.grow} numberOfLines={2}>
          {error ?? (card.isError ? (card.error instanceof Error ? card.error.message : t('games.errors.unknown')) : state ? inviteStateLabel(state) : t('games.chatInvite.loading'))}
        </Text>
        {state === 'open' || state === 'joined' ? (
          <Button label={state === 'joined' ? t('games.chatInvite.open') : t('games.chatInvite.join')} compact height={32} loading={busy} onPress={() => void join()} />
        ) : null}
      </View>
    </View>
  );
}
