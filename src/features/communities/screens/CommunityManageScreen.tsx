import { Stack, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { can } from '@/features/chat/public';
import { Avatar, ErrorState, IconButton, ListGroup, ListRow, LoadingState, LoadMore, Notice, Screen, StatCell, Toggle } from '@/shared/components';
import { usePaged } from '@/shared/paging';
import { confirmAction } from '@/shared/utils/dialog';

import { ChannelsSheet, EditCommunitySheet, InviteFriendsSheet, ReportsSheet, RolesSheet, type Run } from '../components/ManageSheets';
import { communityKeys, unwrap, useCommunity, useCommunityChannels, useCommunityImages } from '../hooks/communityQueries';
import { communityService } from '../services';

type Open = 'edit' | 'channels' | 'roles' | 'reports' | 'invite' | null;

/** Requests, settings, channels, roles with invite links, reports and closing. Each row shows only for roles that may. */
export function CommunityManageScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const community = useCommunity(communityId);
  const channels = useCommunityChannels(communityId, true);
  const c = community.data;
  const role = c?.myRole ?? null;
  const canSettings = can('community', role, 'manage_settings');
  const canChannels = can('community', role, 'manage_channels');
  const canRequests = can('community', role, 'review_requests');
  const canInvites = can('community', role, 'manage_invites');
  const canReports = can('community', role, 'view_reports');

  const friendsOn = useIsModuleAvailable('friends');
  const [open, setOpen] = useState<Open>(null);
  const counts = useQuery({ queryKey: [...communityKeys.all, 'waiting', communityId], enabled: canRequests || canReports, queryFn: async () => unwrap(await communityService.waiting(communityId)) });
  const requests = usePaged({ queryKey: communityKeys.requests(communityId), enabled: canRequests, load: (at) => communityService.listRequests(communityId, at), idOf: (r) => r.id });
  const invites = usePaged({ queryKey: communityKeys.invites(communityId), enabled: canInvites && open === 'roles', load: (at) => communityService.listInvites(communityId, at), idOf: (i) => i.id });
  const reports = usePaged({ queryKey: communityKeys.reports(communityId), enabled: canReports && open === 'reports', load: (at) => communityService.listReports(communityId, at), idOf: (r) => r.id });
  const images = useCommunityImages([c?.coverPath, c?.avatarPath]);

  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (community.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (community.isError || !c) return <Screen><ErrorState message={community.error?.message} onRetry={() => void community.refetch()} /></Screen>;

  const refresh = () => void queryClient.invalidateQueries({ queryKey: communityKeys.all });
  const run: Run = async (action, success) => {
    setBusy(true);
    setMessage(null);
    const r = await action;
    setBusy(false);
    if (!r.ok) setMessage({ tone: 'error', text: r.error.message });
    else {
      if (success) setMessage({ tone: 'success', text: success });
      refresh();
    }
    return r.ok;
  };
  const ask = (title: string, text: string, action: () => void) =>
    confirmAction({ title, message: text, confirmLabel: t('communities.manage.confirm'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: action });

  const createInvite = async () => {
    const result = await communityService.createInvite(communityId, 72, null);
    setOpen(null);
    if (!result.ok) return setMessage({ tone: 'error', text: result.error.message });
    setMessage({ tone: 'success', text: t('communities.manage.inviteCreated') });
    refresh();
    void Share.share({ message: Linking.createURL(ROUTES.communityJoin(result.value)) });
  };

  const waiting = requests.data ?? [];
  const requestCount = counts.data?.requests ?? waiting.length;
  const reportCount = counts.data?.reports ?? 0;
  const channelCount = channels.data?.length ?? 0;

  return (
    <>
      <Stack.Screen options={{ title: t('communities.manage.title') }} />
      <Screen>
        {message ? <Notice tone={message.tone} message={message.text} /> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatCell value={formatNumber(c.memberCount)} label={t('communities.manage.statMembers')} onPress={() => router.push(ROUTES.communityMembers(c.id))} />
          {canRequests ? <StatCell value={formatNumber(requestCount)} label={t('communities.manage.statRequests')} /> : null}
          {canReports ? <StatCell value={formatNumber(reportCount)} label={t('communities.manage.statReports')} onPress={() => setOpen('reports')} /> : null}
        </View>

        {canRequests && waiting.length > 0 ? (
          <ListGroup title={t('communities.manage.requests')}>
            {waiting.map((r) => {
              const name = r.displayName ?? r.username;
              return (
                <ListRow
                  key={r.id}
                  title={name}
                  subtitle={r.message ?? t('communities.manage.wantsToJoin')}
                  leading={<Avatar name={name} userId={r.userId} uri={r.avatarUrl} size={44} />}
                  trailing={
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <IconButton icon="check" variant="solid" label={t('communities.manage.approve')} onPress={() => void run(communityService.reviewRequest(r.id, true))} />
                      <IconButton icon="close" label={t('communities.manage.reject')} onPress={() => void run(communityService.reviewRequest(r.id, false))} />
                    </View>
                  }
                />
              );
            })}
          </ListGroup>
        ) : null}
        <LoadMore query={requests} />

        <ListGroup>
          {canSettings ? <ListRow icon="pen" title={t('communities.manage.edit')} onPress={() => setOpen('edit')} /> : null}
          {canChannels ? <ListRow icon="messages" title={t('communities.manage.channels')} subtitle={t('communities.manage.channelCount', { count: channelCount })} onPress={() => setOpen('channels')} /> : null}
          {canInvites && friendsOn ? <ListRow icon="people" title={t('communities.manage.inviteFriends')} onPress={() => setOpen('invite')} /> : null}
          {canInvites || canSettings ? <ListRow icon="shield" title={t('communities.manage.roles')} onPress={() => setOpen('roles')} /> : null}
          {canSettings ? (
            <ListRow
              icon="lock"
              title={t('communities.manage.approval')}
              trailing={
                <Toggle
                  value={c.visibility !== 'public'}
                  disabled={busy || c.visibility === 'invite_only'}
                  accessibilityLabel={t('communities.manage.approval')}
                  onValueChange={(on) => void run(communityService.update(c.id, { visibility: on ? 'private' : 'public' }), t('communities.manage.saved'))}
                />
              }
            />
          ) : null}
          {canReports ? <ListRow icon="flag" title={t('communities.manage.reports')} subtitle={t('communities.manage.reportsWaiting', { count: reportCount })} onPress={() => setOpen('reports')} /> : null}
        </ListGroup>

        {can('community', role, 'delete_community') ? (
          <ListGroup>
            <ListRow
              icon="close"
              danger
              chevron={false}
              title={t('communities.manage.close')}
              subtitle={t('communities.manage.cannotUndo')}
              onPress={() => ask(t('communities.manage.closeTitle'), t('communities.manage.closeText'), () => void run(communityService.close(communityId)).then((ok) => { if (ok) router.replace(ROUTES.communities); }))}
            />
          </ListGroup>
        ) : null}
      </Screen>

      <EditCommunitySheet
        visible={open === 'edit'}
        community={c}
        coverUrl={c.coverPath ? images[c.coverPath] : undefined}
        logoUrl={c.avatarPath ? images[c.avatarPath] : undefined}
        busy={busy}
        onClose={() => setOpen(null)}
        run={run}
        onProblem={(text) => { setOpen(null); setMessage({ tone: 'error', text }); }}
      />
      <ChannelsSheet
        visible={open === 'channels'}
        communityId={c.id}
        channels={channels.data ?? []}
        busy={busy}
        onClose={() => setOpen(null)}
        run={run}
        onDelete={(ch) => { setOpen(null); ask(t('communities.manage.deleteChannelTitle'), t('communities.manage.deleteChannelText'), () => void run(communityService.deleteChannel(ch.id))); }}
      />
      <InviteFriendsSheet visible={open === 'invite'} communityId={c.id} onClose={() => setOpen(null)} />
      <RolesSheet
        visible={open === 'roles'}
        invites={invites}
        canInvite={canInvites}
        onClose={() => setOpen(null)}
        onMembers={() => { setOpen(null); router.push(ROUTES.communityMembers(c.id)); }}
        onCreateInvite={() => void createInvite()}
        onRevoke={(id) => void run(communityService.revokeInvite(id))}
      />
      <ReportsSheet visible={open === 'reports'} reports={reports} onClose={() => setOpen(null)} onResolve={(id, dismiss) => void run(communityService.resolveReport(id, dismiss))} />
    </>
  );
}
