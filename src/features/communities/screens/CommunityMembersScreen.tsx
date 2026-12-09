import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { assignableRoles, can, outranks } from '@/features/chat/public';
import { Avatar, Badge, Button, ListItem, Notice, QueryBoundary, Screen } from '@/shared/components';

import { communityKeys, useCommunity, useCommunityMembers } from '../hooks/communityQueries';
import { communityService } from '../services';
import type { CommunityMember } from '../types';

const createStyles = (t: Theme) => ({
  actions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, paddingBottom: t.spacing.md },
});

/** The member list with role changes, mute, kick and ban. The buttons only mirror what the server will allow. */
export function CommunityMembersScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const me = useCurrentUserId();
  const community = useCommunity(communityId);
  const members = useCommunityMembers(communityId);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const myRole = community.data?.myRole ?? null;
  const roleLabel = (role: string) => td(`messages.group.role${role.charAt(0).toUpperCase()}${role.slice(1)}`, role);

  const run = async (action: Promise<{ ok: true } | { ok: false; error: { message: string } }>) => {
    setError(null);
    const r = await action;
    if (!r.ok) setError(r.error.message);
    else void queryClient.invalidateQueries({ queryKey: communityKeys.members(communityId) });
  };
  const confirm = (title: string, action: () => void) =>
    Alert.alert(title, undefined, [{ text: t('common.shared.cancel'), style: 'cancel' }, { text: t('communities.manage.confirm'), style: 'destructive', onPress: action }]);

  const controls = (m: CommunityMember) => {
    if (m.userId === me || !outranks(myRole, m.role)) return null;
    const roles = assignableRoles('community', myRole).filter((r) => r !== m.role);
    const muted = m.mutedUntil !== null && new Date(m.mutedUntil).getTime() > Date.now();
    return (
      <View style={styles.actions}>
        {m.status === 'active' ? roles.map((r) => <Button key={r} compact variant="secondary" label={t('communities.members.setRole', { role: roleLabel(r) })} onPress={() => void run(communityService.setRole(communityId, m.userId, r))} />) : null}
        {m.status === 'active' && can('community', myRole, 'mute_members') ? (
          <Button compact variant="secondary" label={muted ? t('communities.members.unmute') : t('communities.members.mute')} onPress={() => void run(communityService.mute(communityId, m.userId, muted ? 0 : 60))} />
        ) : null}
        {m.status === 'active' && can('community', myRole, 'manage_members') ? (
          <>
            <Button compact variant="secondary" label={t('communities.members.kick')} onPress={() => confirm(t('communities.members.kick'), () => void run(communityService.kick(communityId, m.userId)))} />
            <Button compact variant="secondary" label={t('communities.members.ban')} onPress={() => confirm(t('communities.members.ban'), () => void run(communityService.ban(communityId, m.userId)))} />
          </>
        ) : null}
        {m.status === 'banned' && can('community', myRole, 'manage_members') ? <Button compact variant="secondary" label={t('communities.members.unban')} onPress={() => void run(communityService.unban(communityId, m.userId))} /> : null}
      </View>
    );
  };

  return (
    <Screen refreshing={members.isRefetching} onRefresh={() => void members.refetch()}>
      {error ? <Notice tone="error" message={error} /> : null}
      <QueryBoundary query={members} loadingLayout="list" emptyTitle={t('communities.members.empty')} emptyIcon="people-outline">
        {(items) => (
          <View>
            {items.map((m) => (
              <View key={m.userId}>
                <ListItem
                  title={m.displayName ?? m.username}
                  subtitle={`@${m.username}`}
                  leading={<Avatar name={m.displayName ?? m.username} uri={m.avatarUrl} size={40} />}
                  trailing={<Badge label={m.status === 'banned' ? t('communities.members.banned') : roleLabel(m.role)} />}
                  onPress={() => setOpen(open === m.userId ? null : m.userId)}
                />
                {open === m.userId ? controls(m) : null}
              </View>
            ))}
          </View>
        )}
      </QueryBoundary>
    </Screen>
  );
}
