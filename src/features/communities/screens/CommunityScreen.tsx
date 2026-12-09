import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { can } from '@/features/chat/public';
import { Badge, Button, DemoDataNotice, ErrorState, Icon, ListItem, LoadingState, Notice, Screen, SectionHeader, Text, TextField } from '@/shared/components';
import { formatCount } from '@/shared/utils';

import { communityKeys, useCommunity, useCommunityChannels } from '../hooks/communityQueries';
import { communityService, isDemoCommunities } from '../services';
import type { ChannelType } from '../types';

const CHANNEL_ICONS: Record<ChannelType, 'chatbubble-outline' | 'megaphone-outline' | 'mic-outline' | 'calendar-outline' | 'images-outline'> = {
  text: 'chatbubble-outline',
  announcement: 'megaphone-outline',
  voice: 'mic-outline',
  event: 'calendar-outline',
  media: 'images-outline',
};

const createStyles = (t: Theme) => ({
  block: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, alignItems: 'center' as const },
});

/** One community: the header, how to join (by visibility), the channels I can open, and the entries for members and management. */
export function CommunityScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const community = useCommunity(communityId);
  const c = community.data;
  const active = c?.myStatus === 'active';
  const channels = useCommunityChannels(communityId, !!c && c.full && (active || c.visibility === 'public'));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  if (community.isPending) return <LoadingState layout="list" count={4} />;
  if (community.isError || !c) return <ErrorState message={community.error?.message ?? t('communities.detail.notFound')} onRetry={() => void community.refetch()} />;

  const refresh = () => void queryClient.invalidateQueries({ queryKey: communityKeys.all });
  const run = async (action: Promise<{ ok: true } | { ok: false; error: { message: string } }>, success?: string) => {
    setBusy(true);
    setMessage(null);
    const r = await action;
    setBusy(false);
    if (!r.ok) setMessage({ tone: 'error', text: r.error.message });
    else {
      if (success) setMessage({ tone: 'success', text: success });
      refresh();
    }
  };
  const confirmLeave = () =>
    Alert.alert(t('communities.detail.leaveTitle'), t('communities.detail.leaveText'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('communities.detail.leave'), style: 'destructive', onPress: () => void run(communityService.leave(c.id)) },
    ]);

  const role = c.myRole;
  const canManage = can('community', role, 'manage_settings') || can('community', role, 'review_requests') || can('community', role, 'view_reports');
  const banned = c.myStatus === 'banned';

  return (
    <>
      <Stack.Screen options={{ title: c.name }} />
      <Screen refreshing={community.isRefetching} onRefresh={() => void community.refetch()}>
        {isDemoCommunities ? <DemoDataNotice message={t('communities.communitiesScreen.demoCommunitiesJoiningCreatingChannel')} /> : null}
        <View style={styles.block}>
          <Text variant="title">{c.name}</Text>
          <View style={styles.row}>
            <Badge label={td(`communities.categories.${c.category}`, c.category)} />
            <Badge label={td(`communities.visibility.${c.visibility}`, c.visibility)} />
            <Text variant="caption" tone="secondary">{t('communities.communityCard.members', { count: c.memberCount, formatted: formatCount(c.memberCount) })}</Text>
          </View>
          {c.description ? <Text>{c.description}</Text> : null}
        </View>
        {message ? <Notice tone={message.tone} message={message.text} /> : null}

        {banned ? <Notice tone="error" message={t('communities.detail.banned')} /> : null}

        {!active && !banned ? (
          <View style={styles.block}>
            {c.visibility === 'public' ? <Button label={t('communities.detail.join')} fullWidth loading={busy} onPress={() => void run(communityService.join(c.id), t('communities.detail.joined'))} /> : null}
            {c.visibility === 'private' && c.requestStatus !== 'pending' ? (
              <>
                <TextField label={t('communities.detail.noteLabel')} value={note} onChangeText={setNote} maxLength={300} />
                <Button label={t('communities.detail.requestJoin')} fullWidth loading={busy} onPress={() => void run(communityService.requestJoin(c.id, note.trim() || null), t('communities.detail.requestSent'))} />
              </>
            ) : null}
            {c.requestStatus === 'pending' ? (
              <>
                <Notice tone="info" message={t('communities.detail.requestPending')} />
                <Button label={t('communities.detail.cancelRequest')} variant="secondary" loading={busy} onPress={() => void run(communityService.cancelRequest(c.id))} />
              </>
            ) : null}
            {c.visibility === 'invite_only' ? <Notice tone="info" message={t('communities.detail.inviteOnlyText')} /> : null}
          </View>
        ) : null}

        {!c.full && !active ? (
          <View style={styles.block}>
            <Icon name="lock-closed-outline" size={24} tone="secondary" />
            <Text variant="subheading">{t('communities.detail.hiddenTitle')}</Text>
            <Text tone="secondary">{t('communities.detail.hiddenText')}</Text>
          </View>
        ) : null}

        {c.full && c.rules ? (
          <View style={styles.block}>
            <SectionHeader title={t('communities.detail.rules')} />
            <Text tone="secondary">{c.rules}</Text>
          </View>
        ) : null}

        {c.full && (active || c.visibility === 'public') ? (
          <View>
            <SectionHeader title={t('communities.detail.channels')} />
            {channels.isPending ? <LoadingState layout="list" count={3} /> : null}
            {channels.data && channels.data.length === 0 ? <Text tone="secondary">{t('communities.detail.noChannels')}</Text> : null}
            {channels.data?.map((ch) => (
              <ListItem
                key={ch.id}
                title={`# ${ch.name}`}
                subtitle={ch.description ?? td(`communities.channelTypes.${ch.type}`, ch.type)}
                leading={<Icon name={CHANNEL_ICONS[ch.type]} size={22} tone="secondary" />}
                trailing={ch.hasUnread ? <Badge label={t('communities.detail.unread')} /> : undefined}
                onPress={() => router.push(ROUTES.communityChannel(c.id, ch.id))}
              />
            ))}
          </View>
        ) : null}

        {active ? (
          <View style={styles.block}>
            <ListItem title={t('communities.detail.members')} leading={<Icon name="people-outline" size={22} tone="secondary" />} onPress={() => router.push(ROUTES.communityMembers(c.id))} />
            {canManage ? <ListItem title={t('communities.detail.manage')} leading={<Icon name="settings-outline" size={22} tone="secondary" />} onPress={() => router.push(ROUTES.communityManage(c.id))} /> : null}
            {role !== 'owner' ? <Button label={t('communities.detail.leave')} variant="secondary" loading={busy} onPress={confirmLeave} /> : <Text variant="caption" tone="secondary">{t('communities.detail.owner')}</Text>}
          </View>
        ) : null}
      </Screen>
    </>
  );
}
