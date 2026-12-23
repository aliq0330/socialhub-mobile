import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { can } from '@/features/chat/public';
import { ReportButton } from '@/features/moderation';
import { Button, DemoDataNotice, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, NavBar, Notice, Screen, Segmented, Text, TextField } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { useCommunityLine } from '../components/CommunityCard';
import { CATEGORY_VENUES } from '../domain/mappers';
import { communityKeys, useChannelPreviews, useCommunity, useCommunityChannels, useCommunityImages } from '../hooks/communityQueries';
import { communityService, isDemoCommunities } from '../services';
import type { ChannelPreview, CommunityChannel } from '../types';

type Tab = 'channels' | 'posts' | 'about';

/** The unread count at the end of a channel row. */
function Unread({ count, label }: { count: number; label: string }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel={label} style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
      <Text variant="captionStrong" style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14, fontWeight: '800' }}>{count}</Text>
    </View>
  );
}

/** One community: the cover, how to join (by visibility), the channels I can open, the posts and what it is about. */
export function CommunityScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const line = useCommunityLine();
  const community = useCommunity(communityId);
  const c = community.data;
  const active = c?.myStatus === 'active';
  const visible = !!c && c.full && (active || c.visibility === 'public');
  const channels = useCommunityChannels(communityId, visible && active);
  const previews = useChannelPreviews(communityId, !!c && active);
  const images = useCommunityImages([c?.coverPath, c?.avatarPath]);
  const [tab, setTab] = useState<'channels' | 'about'>('channels');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  if (community.isPending) return <Screen safeTop><NavBar /><LoadingState layout="list" count={4} /></Screen>;
  if (community.isError || !c) return <Screen safeTop><NavBar /><ErrorState message={community.error?.message ?? t('communities.detail.notFound')} onRetry={() => void community.refetch()} /></Screen>;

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
    confirmAction({
      title: t('communities.detail.leaveTitle'),
      message: t('communities.detail.leaveText'),
      confirmLabel: t('communities.detail.leave'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () => void run(communityService.leave(c.id)),
    });

  const role = c.myRole;
  const canManage = can('community', role, 'manage_settings') || can('community', role, 'review_requests') || can('community', role, 'view_reports');
  const banned = c.myStatus === 'banned';
  const coverUrl = c.coverPath ? images[c.coverPath] : undefined;
  const logoUrl = c.avatarPath ? images[c.avatarPath] : undefined;
  const main = channels.data?.find((ch) => ch.type === 'text') ?? channels.data?.[0];
  const byChannel = new Map((previews.data ?? []).map((p) => [p.channelId, p]));

  const channelIcon = (ch: CommunityChannel) =>
    ch.access !== 'everyone' ? 'lock' : ch.type === 'media' ? 'image' : ch.type === 'announcement' ? 'bell' : ch.type === 'voice' ? 'mic' : ch.type === 'event' ? 'calendar' : 'messages';
  const channelLine = (ch: CommunityChannel, p: ChannelPreview | undefined) => {
    if (ch.access === 'admins') return t('communities.detail.adminsOnly');
    if (ch.type === 'media' && p && p.images > 0) return t('communities.detail.newPhotos', { count: p.images });
    if (p?.type) {
      const what = p.content?.trim() || (p.type === 'image' ? t('communities.detail.photo') : t('communities.detail.attachment'));
      // An announcement speaks for the community, not for whoever typed it.
      return ch.type === 'announcement' || !p.senderName ? what : `${p.senderName}: ${what}`;
    }
    return ch.description ?? td(`communities.channelTypes.${ch.type}`, ch.type);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen gap={0} refreshing={community.isRefetching} onRefresh={() => { void community.refetch(); void previews.refetch(); }} contentContainerStyle={{ paddingHorizontal: 0 }}>
        <View style={{ height: 190 }}>
          <Image source={coverUrl ? { uri: coverUrl } : venueCardArt(CATEGORY_VENUES[c.category])} resizeMode="cover" accessibilityIgnoresInvertColors accessibilityLabel={t('communities.detail.cover')} style={{ width: '100%', height: 190 }} />
          <View style={{ position: 'absolute', left: 16, right: 16, top: Math.max(insets.top, 44), flexDirection: 'row', justifyContent: 'space-between' }}>
            <IconButton icon="chevron-left" variant="glass" label={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.communities))} />
            {active && canManage ? <IconButton icon="gear" variant="glass" label={t('communities.detail.manage')} onPress={() => router.push(ROUTES.communityManage(c.id))} /> : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 14 }}>
          {isDemoCommunities ? <DemoDataNotice message={t('communities.communitiesScreen.demoCommunitiesJoiningCreatingChannel')} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {logoUrl ? <Image source={{ uri: logoUrl }} accessibilityIgnoresInvertColors style={{ width: 52, height: 52, borderRadius: 18 }} /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="title" accessibilityRole="header" style={{ fontSize: 26, lineHeight: 32, letterSpacing: -1.2, fontWeight: '800' }}>{c.name}</Text>
              <Text variant="caption" tone="secondary">{line(c)}</Text>
            </View>
          </View>
          {message ? <Notice tone={message.tone} message={message.text} /> : null}
          {banned ? <Notice tone="error" message={t('communities.detail.banned')} /> : null}

          {active ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button flex height={48} icon="messages" label={t('communities.detail.chat')} disabled={!main} onPress={() => main && router.push(ROUTES.communityChannel(c.id, main.id))} />
              <Button flex height={48} icon="people" variant="secondary" label={t('communities.detail.members')} onPress={() => router.push(ROUTES.communityMembers(c.id))} />
            </View>
          ) : null}

          {!active && !banned ? (
            <View style={{ gap: 12 }}>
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

          {!c.full && !active ? <Notice tone="info" icon="lock" title={t('communities.detail.hiddenTitle')} message={t('communities.detail.hiddenText')} /> : null}

          {visible ? (
            <>
              <Segmented<Tab>
                accessibilityLabel={c.name}
                options={[{ value: 'channels', label: t('communities.detail.channels') }, { value: 'posts', label: t('communities.detail.posts') }, { value: 'about', label: t('communities.detail.about') }]}
                value={tab}
                onChange={(next) => (next === 'posts' ? router.push(ROUTES.communityPosts(c.id)) : setTab(next))}
              />
              {tab === 'channels' ? (
                <>
                  {!active ? <EmptyState icon="chatbubbles-outline" title={t('communities.detail.joinFirstTitle')} description={t('communities.detail.joinFirstText')} /> : null}
                  {active && channels.isPending ? <LoadingState layout="list" count={3} /> : null}
                  {channels.isError ? <ErrorState message={channels.error.message} onRetry={() => void channels.refetch()} /> : null}
                  {channels.data && channels.data.length === 0 ? <EmptyState icon="chatbubbles-outline" title={t('communities.detail.noChannels')} /> : null}
                  {channels.data && channels.data.length > 0 ? (
                    <ListGroup>
                      {channels.data.map((ch) => {
                        const p = byChannel.get(ch.id);
                        const unread = p && !(ch.type === 'media' && p.images > 0) ? p.unread : 0;
                        return (
                          <ListRow
                            key={ch.id}
                            icon={channelIcon(ch)}
                            title={`# ${ch.name}`}
                            subtitle={channelLine(ch, p)}
                            chevron={false}
                            trailing={unread > 0 ? <Unread count={unread} label={t('communities.detail.unread')} /> : undefined}
                            onPress={() => router.push(ROUTES.communityChannel(c.id, ch.id))}
                          />
                        );
                      })}
                    </ListGroup>
                  ) : null}
                </>
              ) : (
                <View style={{ gap: 14 }}>
                  <View style={{ padding: 14, borderRadius: 24, backgroundColor: colors.surface, gap: 8 }}>
                    {c.description ? <Text>{c.description}</Text> : null}
                    <Text variant="caption" tone="secondary">{td(`communities.categories.${c.category}`, c.category)}</Text>
                    {c.rules ? (
                      <>
                        <Text variant="bodyStrong" accessibilityRole="header">{t('communities.detail.rules')}</Text>
                        <Text tone="secondary">{c.rules}</Text>
                      </>
                    ) : null}
                  </View>
                  {role !== 'owner' && !isDemoCommunities ? <ReportButton targetKind="community" targetId={c.id} /> : null}
                  {active && role !== 'owner' ? <Button label={t('communities.detail.leave')} variant="danger" fullWidth loading={busy} onPress={confirmLeave} /> : null}
                </View>
              )}
            </>
          ) : null}
        </View>
      </Screen>
    </>
  );
}
