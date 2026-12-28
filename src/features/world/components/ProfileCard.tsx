import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { ActionList, Avatar, Badge, Button, Text, type MenuAction } from '@/shared/components';

import type { PlayerInfo } from '../engine/types';

import { Sheet } from './Sheet';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  head: { alignItems: 'center' as const, gap: t.spacing.xs },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs },
  actions: { gap: t.spacing.sm },
});

interface Props {
  player: PlayerInfo | null;
  onClose: () => void;
  /** Host/moderator tools. Undefined when the viewer cannot moderate. */
  moderation?: { onMute: () => void; onKick: () => void; onBan: () => void };
  /** Their seat, and whether they help me keep order: what I may change, on top of the rest. */
  extra?: readonly MenuAction[];
  /** Real accounts only: the demo bots have no profile page. */
  canOpenProfile: boolean;
  /** Called just before another screen opens over the room (the phone turns back to portrait). */
  onLeaveRoomView?: () => void;
  /** Report this person to SocialHub moderators (Phase 9). Undefined when reporting is not available. */
  onReport?: () => void;
}

/** Profile card shown when you approach or tap a player. Private messages go through the Messages tab. */
export function ProfileCard({ player, onClose, moderation, extra = [], canOpenProfile, onLeaveRoomView, onReport }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <Sheet scroll visible={!!player} title={t('multiplayer.profileCard.player')} onClose={onClose}>
      {player ? (
        <>
          <View style={styles.head}>
            <Avatar name={player.displayName} userId={player.userId} uri={player.avatarUrl ?? undefined} size={72} />
            <Text variant="subheading">{player.displayName}</Text>
            {player.username ? <Text tone="muted">@{player.username}</Text> : null}
            <View style={styles.badges}>
              {player.isHost ? <Badge label={t('common.shared.host')} tone="primary" /> : null}
              {player.isModerator ? <Badge label={t('multiplayer.profileCard.moderator')} /> : null}
            </View>
          </View>
          <View style={styles.actions}>
            {extra.length > 0 ? <ActionList actions={extra} onClose={onClose} /> : null}
            {canOpenProfile && player.username ? (
              <Button
                label={t('multiplayer.profileCard.viewProfile')}
                icon="person-outline"
                variant="secondary"
                onPress={() => {
                  onClose();
                  onLeaveRoomView?.();
                  router.push(ROUTES.user(player.username));
                }}
              />
            ) : null}
            {canOpenProfile ? (
              <Button
                label={t('multiplayer.profileCard.sendPrivateMessage')}
                icon="chatbubble-outline"
                variant="secondary"
                onPress={() => {
                  onClose();
                  onLeaveRoomView?.();
                  router.push(ROUTES.messages);
                }}
              />
            ) : null}
            {onReport ? <Button label={t('moderation.report.button')} icon="flag-outline" variant="ghost" onPress={onReport} /> : null}
            {moderation ? (
              <>
                <Button label={t('multiplayer.profileCard.mute10Minutes')} icon="volume-mute-outline" variant="secondary" onPress={moderation.onMute} />
                <Button label={t('multiplayer.profileCard.removeRoom')} icon="exit-outline" variant="secondary" onPress={moderation.onKick} />
                <Button label={t('multiplayer.profileCard.banRoom')} icon="ban-outline" variant="secondary" onPress={moderation.onBan} />
              </>
            ) : null}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}
