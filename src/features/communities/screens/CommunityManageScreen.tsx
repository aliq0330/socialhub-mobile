import { Stack, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatDate, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { can } from '@/features/chat/public';
import { Avatar, Button, Chip, ErrorState, ListItem, LoadingState, Notice, Screen, SectionHeader, Text, TextField } from '@/shared/components';

import { communityKeys, unwrap, useCommunity, useCommunityChannels } from '../hooks/communityQueries';
import { communityService } from '../services';
import { CATEGORIES, type ChannelType, type CommunityCategory, type CommunityVisibility } from '../types';

const VISIBILITIES: readonly CommunityVisibility[] = ['public', 'private', 'invite_only'];
const CHANNEL_TYPES: readonly ChannelType[] = ['text', 'announcement', 'voice', 'event', 'media'];
type Result = Promise<{ ok: true } | { ok: false; error: { message: string } }>;

const createStyles = (t: Theme) => ({
  block: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  buttons: { flexDirection: 'row' as const, gap: t.spacing.sm },
});

/** Settings, channels, join requests, invite links, reports and closing. Each block shows only for roles that hold the permission. */
export function CommunityManageScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const styles = useStyles(createStyles);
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

  const requests = useQuery({ queryKey: communityKeys.requests(communityId), enabled: canRequests, queryFn: async () => unwrap(await communityService.listRequests(communityId)) });
  const invites = useQuery({ queryKey: communityKeys.invites(communityId), enabled: canInvites, queryFn: async () => unwrap(await communityService.listInvites(communityId)) });
  const reports = useQuery({ queryKey: communityKeys.reports(communityId), enabled: canReports, queryFn: async () => unwrap(await communityService.listReports(communityId)) });

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('other');
  const [visibility, setVisibility] = useState<CommunityVisibility>('public');
  const [channelName, setChannelName] = useState('');
  const [channelType, setChannelType] = useState<ChannelType>('text');
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!c) return;
    setName(c.name);
    setDescription(c.description ?? '');
    setRules(c.rules ?? '');
    setCategory(c.category);
    setVisibility(c.visibility);
  }, [c]);

  if (community.isPending) return <LoadingState layout="list" count={4} />;
  if (community.isError || !c) return <ErrorState message={community.error?.message} onRetry={() => void community.refetch()} />;

  const refresh = () => void queryClient.invalidateQueries({ queryKey: communityKeys.all });
  const run = async (action: Result, success?: string) => {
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
  const confirm = (title: string, text: string | undefined, action: () => void) =>
    Alert.alert(title, text, [{ text: t('common.shared.cancel'), style: 'cancel' }, { text: t('communities.manage.confirm'), style: 'destructive', onPress: action }]);

  const createInvite = async () => {
    const result = await communityService.createInvite(communityId, 72, null);
    if (!result.ok) return setMessage({ tone: 'error', text: result.error.message });
    setMessage({ tone: 'success', text: t('communities.manage.inviteCreated') });
    refresh();
    void Share.share({ message: Linking.createURL(ROUTES.communityJoin(result.value)) });
  };

  return (
    <>
      <Stack.Screen options={{ title: t('communities.manage.title') }} />
      <Screen>
        {message ? <Notice tone={message.tone} message={message.text} /> : null}

        {canSettings ? (
          <View style={styles.block}>
            <SectionHeader title={t('communities.manage.settings')} />
            <TextField label={t('communities.create.name')} value={name} onChangeText={setName} maxLength={50} />
            <TextField label={t('communities.create.description')} value={description} onChangeText={setDescription} multiline maxLength={500} />
            <View style={styles.chips}>{CATEGORIES.map((k) => <Chip key={k} label={td(`communities.categories.${k}`, k)} selected={category === k} onPress={() => setCategory(k)} />)}</View>
            <View style={styles.chips}>{VISIBILITIES.map((v) => <Chip key={v} label={td(`communities.visibility.${v}`, v)} selected={visibility === v} onPress={() => setVisibility(v)} />)}</View>
            <TextField label={t('communities.create.rules')} value={rules} onChangeText={setRules} multiline maxLength={2000} />
            <Button label={t('communities.manage.save')} loading={busy} onPress={() => void run(communityService.update(communityId, { name: name.trim(), description: description.trim() || null, rules: rules.trim() || null, category, visibility }), t('communities.manage.saved'))} />
          </View>
        ) : null}

        {canChannels ? (
          <View style={styles.block}>
            <SectionHeader title={t('communities.manage.channels')} />
            {channels.data?.map((ch) => (
              <ListItem
                key={ch.id}
                title={`# ${ch.name}`}
                subtitle={td(`communities.channelTypes.${ch.type}`, ch.type)}
                trailing={<Button compact variant="ghost" label={t('communities.manage.deleteChannel')} onPress={() => confirm(t('communities.manage.deleteChannelTitle'), t('communities.manage.deleteChannelText'), () => void run(communityService.deleteChannel(ch.id)))} />}
              />
            ))}
            <TextField label={t('communities.manage.channelName')} helper={t('communities.manage.channelNameHint')} value={channelName} onChangeText={setChannelName} autoCapitalize="none" maxLength={40} />
            <View style={styles.chips}>{CHANNEL_TYPES.map((k) => <Chip key={k} label={td(`communities.channelTypes.${k}`, k)} selected={channelType === k} onPress={() => setChannelType(k)} />)}</View>
            <Button
              label={t('communities.manage.addChannel')}
              variant="secondary"
              disabled={channelName.trim().length < 1}
              loading={busy}
              onPress={() => void (async () => {
                const r = await communityService.createChannel(communityId, { name: channelName.trim().toLowerCase(), type: channelType });
                if (!r.ok) setMessage({ tone: 'error', text: r.error.message });
                else { setChannelName(''); refresh(); }
              })()}
            />
          </View>
        ) : null}

        {canRequests ? (
          <View>
            <SectionHeader title={t('communities.manage.requests')} />
            {requests.data?.length === 0 ? <Text tone="secondary">{t('communities.manage.noRequests')}</Text> : null}
            {requests.data?.map((r) => (
              <View key={r.id} style={styles.block}>
                <ListItem title={r.displayName ?? r.username} subtitle={r.message ?? `@${r.username}`} leading={<Avatar name={r.displayName ?? r.username} uri={r.avatarUrl} size={40} />} />
                <View style={styles.buttons}>
                  <Button compact label={t('communities.manage.approve')} onPress={() => void run(communityService.reviewRequest(r.id, true))} />
                  <Button compact variant="secondary" label={t('communities.manage.reject')} onPress={() => void run(communityService.reviewRequest(r.id, false))} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {canInvites ? (
          <View>
            <SectionHeader title={t('communities.manage.invites')} />
            {invites.data?.length === 0 ? <Text tone="secondary">{t('communities.manage.noInvites')}</Text> : null}
            {invites.data?.map((i) => (
              <ListItem
                key={i.id}
                title={i.revokedAt ? t('communities.manage.revoked') : t('communities.manage.active')}
                subtitle={[i.expiresAt ? t('communities.manage.inviteExpires', { date: formatDate(i.expiresAt, 'medium') }) : '', i.usesLeft !== null ? t('communities.manage.inviteUses', { count: i.usesLeft }) : ''].filter(Boolean).join(' · ')}
                trailing={i.revokedAt ? undefined : <Button compact variant="ghost" label={t('communities.manage.revoke')} onPress={() => void run(communityService.revokeInvite(i.id))} />}
              />
            ))}
            <Button label={t('communities.manage.createInvite')} variant="secondary" onPress={() => void createInvite()} />
          </View>
        ) : null}

        {canReports ? (
          <View>
            <SectionHeader title={t('communities.manage.reports')} />
            {reports.data?.length === 0 ? <Text tone="secondary">{t('communities.manage.noReports')}</Text> : null}
            {reports.data?.map((r) => (
              <View key={r.id} style={styles.block}>
                <Text>{t('communities.manage.reportLine', { reporter: r.reporterName ?? '?', sender: r.senderName ?? '?', channel: r.channelName ?? '?', reason: r.reason })}</Text>
                {r.messageContent ? <Text variant="caption" tone="secondary" numberOfLines={3}>{r.messageContent}</Text> : null}
                <View style={styles.buttons}>
                  <Button compact label={t('communities.manage.resolve')} onPress={() => void run(communityService.resolveReport(r.id, false))} />
                  <Button compact variant="secondary" label={t('communities.manage.dismiss')} onPress={() => void run(communityService.resolveReport(r.id, true))} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {can('community', role, 'delete_community') ? (
          <Button
            label={t('communities.manage.close')}
            variant="secondary"
            onPress={() => confirm(t('communities.manage.closeTitle'), t('communities.manage.closeText'), () => void run(communityService.close(communityId)).then((ok) => { if (ok) router.replace(ROUTES.communities); }))}
          />
        ) : null}
      </Screen>
    </>
  );
}
