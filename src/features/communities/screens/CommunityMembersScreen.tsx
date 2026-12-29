import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useCurrentUserId } from '@/features/account/public';
import { assignableRoles, can, outranks } from '@/features/chat/public';
import { ActionMenu, Avatar, Badge, EmptyState, IconButton, ListGroup, ListRow, LoadMore, Notice, QueryBoundary, Screen, SearchField, type MenuAction } from '@/shared/components';
import { useSettled } from '@/shared/paging';
import { confirmAction } from '@/shared/utils/dialog';

import { communityKeys, useCommunity, useCommunityMembers } from '../hooks/communityQueries';
import { communityService } from '../services';
import type { CommunityMember } from '../types';

/** The member list: who runs the community first, then everyone else with the actions my role allows. */
export function CommunityMembersScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useCurrentUserId();
  const community = useCommunity(communityId);
  const [search, setSearch] = useState('');
  const members = useCommunityMembers(communityId, useSettled(search));
  const [selected, setSelected] = useState<CommunityMember | null>(null);
  const [error, setError] = useState<string | null>(null);
  const myRole = community.data?.myRole ?? null;
  const roleLabel = (role: string) => (role === 'owner' ? t('communities.members.founder') : td(`messages.group.role${role.charAt(0).toUpperCase()}${role.slice(1)}`, role));

  const run = async (action: Promise<{ ok: true } | { ok: false; error: { message: string } }>) => {
    setError(null);
    const r = await action;
    if (!r.ok) setError(r.error.message);
    else void queryClient.invalidateQueries({ queryKey: communityKeys.all });
  };
  const ask = (title: string, action: () => void, message = '') =>
    confirmAction({ title, message, confirmLabel: t('communities.manage.confirm'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: action });

  const actionsFor = (m: CommunityMember): MenuAction[] => {
    const list: MenuAction[] = [{ key: 'profile', label: t('communities.members.profile'), icon: 'person-outline', onPress: () => router.push(ROUTES.user(m.username)) }];
    if (m.userId === me || !outranks(myRole, m.role)) return list;
    const manage = can('community', myRole, 'manage_members');
    if (m.status === 'banned') {
      if (manage) list.push({ key: 'unban', label: t('communities.members.unban'), icon: 'check', onPress: () => void run(communityService.unban(communityId, m.userId)) });
      return list;
    }
    for (const r of assignableRoles('community', myRole)) {
      if (r !== m.role) list.push({ key: r, label: t('communities.members.setRole', { role: roleLabel(r) }), icon: 'shield', onPress: () => void run(communityService.setRole(communityId, m.userId, r)) });
    }
    const muted = m.mutedUntil !== null && new Date(m.mutedUntil).getTime() > Date.now();
    if (can('community', myRole, 'mute_members')) list.push({ key: 'mute', label: muted ? t('communities.members.unmute') : t('communities.members.mute'), icon: 'volume-off', onPress: () => void run(communityService.mute(communityId, m.userId, muted ? 0 : 60)) });
    if (can('community', myRole, 'transfer_ownership')) {
      list.push({
        key: 'transfer', label: t('communities.members.transfer'), icon: 'star', danger: true,
        onPress: () => ask(t('communities.members.transferTitle', { name: m.displayName ?? m.username }), () => void run(communityService.transferOwnership(communityId, m.userId)), t('communities.members.transferText')),
      });
    }
    if (manage) {
      list.push({ key: 'kick', label: t('communities.members.kick'), icon: 'exit', danger: true, onPress: () => ask(t('communities.members.kick'), () => void run(communityService.kick(communityId, m.userId))) });
      list.push({ key: 'ban', label: t('communities.members.ban'), icon: 'ban', danger: true, onPress: () => ask(t('communities.members.ban'), () => void run(communityService.ban(communityId, m.userId))) });
    }
    return list;
  };

  // The list is for members (the server refuses it to anyone else): say how to get in instead of an error.
  if (community.data && community.data.myStatus !== 'active') {
    return (
      <Screen>
        <EmptyState icon="people-circle-outline" title={t('communities.members.joinFirstTitle')} description={t('communities.members.joinFirstText')} actionLabel={t('communities.members.openCommunity')} onAction={() => router.replace(ROUTES.community(communityId))} />
      </Screen>
    );
  }

  const row = (m: CommunityMember, staff: boolean) => {
    const name = m.displayName ?? m.username;
    return (
      <ListRow
        key={m.userId}
        title={name}
        subtitle={`@${m.username}`}
        leading={<Avatar name={name} userId={m.userId} uri={m.avatarUrl} size={44} />}
        chevron={false}
        onPress={() => router.push(ROUTES.user(m.username))}
        actions={
          staff && (m.userId === me || !outranks(myRole, m.role)) ? (
            <Badge tone="primary" label={roleLabel(m.role)} />
          ) : (
            <IconButton icon="more" label={t('communities.members.options', { name })} onPress={() => setSelected(m)} />
          )
        }
      />
    );
  };

  return (
    <Screen refreshing={members.isRefetching} onRefresh={() => void members.refetch()}>
      <SearchField value={search} onChangeText={setSearch} placeholder={t('communities.members.search')} />
      {error ? <Notice tone="error" message={error} /> : null}
      <QueryBoundary query={members} loadingLayout="list" emptyTitle={t('communities.members.empty')} emptyIcon="people-outline">
        {(items) => {
          const staff = items.filter((m) => m.status === 'active' && m.role !== 'member');
          const others = items.filter((m) => m.status === 'active' && m.role === 'member');
          const banned = items.filter((m) => m.status === 'banned');
          const total = community.data?.memberCount ?? items.length;
          return (
            <>
              {staff.length > 0 ? <ListGroup title={t('communities.members.staff')}>{staff.map((m) => row(m, true))}</ListGroup> : null}
              {others.length > 0 ? <ListGroup title={t('communities.members.allCount', { formatted: formatNumber(total) })}>{others.map((m) => row(m, false))}</ListGroup> : null}
              {banned.length > 0 ? <ListGroup title={t('communities.members.banned')}>{banned.map((m) => row(m, false))}</ListGroup> : null}
            </>
          );
        }}
      </QueryBoundary>
      <LoadMore query={members} />
      <ActionMenu visible={selected !== null} title={selected?.displayName ?? selected?.username ?? ''} actions={selected ? actionsFor(selected) : []} onClose={() => setSelected(null)} />
    </Screen>
  );
}
