import { useState } from 'react';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, Chip, Icon, ListItem, Text } from '@/shared/components';

import {
  checkRoleAssignment,
  evaluatePermission,
  getRole,
  type ModerationAction,
  type Participant,
  type Result,
  type RoleId,
  type RoomView,
  type UserId,
  type VenueDefinition,
} from '../engine';
import { useT } from '@/core/i18n';

interface ParticipantListProps {
  definition: VenueDefinition;
  room: RoomView;
  meId: UserId;
  onAssignRole: (targetId: UserId, roleId: RoleId) => Promise<Result<unknown>>;
  onModerate: (action: ModerationAction) => Promise<Result<unknown>>;
}

const MAX_ROWS = 25;

const createStyles = (t: Theme) => ({
  actions: { gap: t.spacing.sm, paddingBottom: t.spacing.md, paddingLeft: 52 },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  trailing: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
});

export function ParticipantList({ definition, room, meId, onAssignRole, onModerate }: ParticipantListProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [openId, setOpenId] = useState<UserId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const me = room.participants.find((p) => p.userId === meId);
  const myRank = me ? (getRole(definition, me.roleId)?.rank ?? 0) : 0;
  const state = { status: room.status, phase: room.phase };
  const canModerate = evaluatePermission(definition, state, me, 'room.moderate').ok;

  const run = async (action: () => Promise<Result<unknown>>) => {
    setError(null);
    const result = await action();
    if (!result.ok) setError(result.error.message);
  };

  const visible = room.participants.slice(0, MAX_ROWS);
  const hidden = room.participants.length - visible.length;

  const renderActions = (target: Participant) => {
    const assignable = definition.roles.filter(
      (role) =>
        role.id !== target.roleId &&
        me &&
        checkRoleAssignment({ definition, actor: me, target, newRoleId: role.id, counts: room.roleCounts }).ok,
    );
    return (
      <View style={styles.actions}>
        {assignable.length > 0 ? (
          <View style={styles.chips}>
            {assignable.map((role) => (
              <Chip key={role.id} label={t('venues.participantList.make', { label: role.label })} onPress={() => void run(() => onAssignRole(target.userId, role.id))} />
            ))}
          </View>
        ) : null}
        <View style={styles.chips}>
          <Button
            label={target.muted ? t('venues.participantList.unmute') : t('venues.participantList.mute')}
            variant="secondary"
            compact
            onPress={() => void run(() => onModerate({ type: target.muted ? 'unmute' : 'mute', targetId: target.userId }))}
          />
          <Button label={t('common.shared.remove')} variant="secondary" compact onPress={() => void run(() => onModerate({ type: 'kick', targetId: target.userId }))} />
          <Button label={t('venues.participantList.ban')} variant="secondary" compact onPress={() => void run(() => onModerate({ type: 'ban', targetId: target.userId }))} />
        </View>
      </View>
    );
  };

  return (
    <Card>
      {visible.map((p) => {
        const role = getRole(definition, p.roleId);
        const outranked = canModerate && p.userId !== meId && (role?.rank ?? 0) < myRank;
        return (
          <View key={p.userId}>
            <ListItem
              title={p.userId === meId ? t('venues.participantList.you', { displayName: p.displayName }) : p.displayName}
              subtitle={p.zoneId ? (definition.zones.find((z) => z.id === p.zoneId)?.label ?? p.zoneId) : undefined}
              leading={<Avatar name={p.displayName} size={40} />}
              trailing={
                <View style={styles.trailing}>
                  {p.muted ? <Icon name="mic-off" size={14} tone="danger" /> : null}
                  {p.simulated ? <Icon name="flask-outline" size={14} tone="muted" /> : null}
                  <Badge label={role?.label ?? p.roleId} tone={p.userId === room.hostId ? 'primary' : 'neutral'} />
                </View>
              }
              onPress={outranked ? () => setOpenId(openId === p.userId ? null : p.userId) : undefined}
            />
            {openId === p.userId && outranked ? renderActions(p) : null}
          </View>
        );
      })}
      {hidden > 0 ? (
        <Text variant="caption" tone="secondary" style={{ paddingVertical: 8 }}>
          and {hidden} more
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {canModerate ? (
        <Text variant="caption" tone="muted" style={{ paddingTop: 8 }}>
          {t('venues.participantList.tapSomeoneRankedBelowChange')}</Text>
      ) : null}
    </Card>
  );
}
