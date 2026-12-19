import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { can } from '@/features/chat/public';
import { ReportButton } from '@/features/moderation';
import { Badge, Button, DemoDataNotice, ErrorState, Icon, LoadingState, Notice, Screen, SectionHeader, Tabs, Text, TextField } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';
import { withAlpha } from '@/shared/utils/color';
import { confirmAction } from '@/shared/utils/dialog';

import { accentIndex } from '../domain/mappers';
import { communityKeys, useCommunity, useCommunityChannels } from '../hooks/communityQueries';
import { communityService, isDemoCommunities } from '../services';

const createStyles = (t: Theme) => ({
  cover: { height: 168, overflow: 'hidden' as const },
  ring: { position: 'absolute' as const, borderWidth: 1.5, borderRadius: 999 },
  coverBar: { position: 'absolute' as const, left: 12, right: 12, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  logo: { width: 76, height: 76, borderRadius: 22, backgroundColor: t.colors.primary, borderWidth: 4, borderColor: t.colors.background, alignItems: 'center' as const, justifyContent: 'center' as const, marginTop: -36 },
  block: { gap: t.spacing.md },
  head: { gap: 6 },
  buttons: { flexDirection: 'row' as const, gap: 10 },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, alignItems: 'center' as const },
  channel: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingVertical: 10 },
  hash: { width: 36, height: 36, borderRadius: t.radius.buttonSmall, backgroundColor: t.colors.surfaceSecondary, alignItems: 'center' as const, justifyContent: 'center' as const },
  chBody: { flex: 1, minWidth: 0 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: t.colors.primary },
});

/** One community: the header, how to join (by visibility), the channels I can open, and the entries for members and management. */
export function CommunityScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const accent = useAccentColor(accentIndex(communityId));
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

  const initials = c.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
  const ringColor = withAlpha(colors.onLobbyDim, 0.16);
  const ringColorSoft = withAlpha(colors.onLobbyDim, 0.12);
  const barBg = colors.hud;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen gap={0} refreshing={community.isRefetching} onRefresh={() => void community.refetch()} contentContainerStyle={{ paddingHorizontal: 0 }}>
        <View style={[styles.cover, { backgroundColor: accent, marginTop: -8 }]}>
          <View style={[styles.ring, { left: -40, top: 40, width: 260, height: 260, borderColor: ringColor }]} />
          <View style={[styles.ring, { left: 10, top: 90, width: 160, height: 160, borderColor: ringColor }]} />
          <View style={[styles.ring, { right: -60, top: -60, width: 220, height: 220, borderColor: ringColorSoft }]} />
          <View style={[styles.coverBar, { top: insets.top + 8 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: barBg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="chevron-left" size={22} color={colors.onHud} />
            </Pressable>
            <View style={{ flex: 1 }} />
            {active && canManage ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('communities.detail.manage')} onPress={() => router.push(ROUTES.communityManage(c.id))} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: barBg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="more" size={22} color={colors.onHud} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, gap: 14 }}>
          <View style={styles.logo}>
            <Text variant="title" style={{ color: colors.onPrimary, fontSize: 26, fontWeight: '800' }}>{initials}</Text>
          </View>
          {isDemoCommunities ? <DemoDataNotice message={t('communities.communitiesScreen.demoCommunitiesJoiningCreatingChannel')} /> : null}
          <View style={styles.head}>
            <Text variant="title" accessibilityRole="header">{c.name}</Text>
            {c.description ? <Text variant="bodyStrong" tone="secondary" style={{ fontWeight: '500' }}>{c.description}</Text> : null}
          </View>
          <View style={styles.row}>
            <Badge label={td(`communities.categories.${c.category}`, c.category)} />
            <Badge label={td(`communities.visibility.${c.visibility}`, c.visibility)} />
            <Text variant="caption" tone="secondary">{t('communities.communityCard.members', { count: c.memberCount, formatted: formatCount(c.memberCount) })}</Text>
          </View>
          {message ? <Notice tone={message.tone} message={message.text} /> : null}

          {banned ? <Notice tone="error" message={t('communities.detail.banned')} /> : null}

          {active ? (
            <View style={styles.buttons}>
              <View style={{ flex: 1 }}>
                <Button label={role === 'owner' ? t('communities.detail.owner') : t('communities.detail.memberOf')} icon="check" variant="secondary" height={44} fullWidth loading={busy} disabled={role === 'owner'} onPress={confirmLeave} />
              </View>
              {canManage ? (
                <View style={{ flex: 1 }}>
                  <Button label={t('communities.detail.manage')} variant="ghost" height={44} fullWidth onPress={() => router.push(ROUTES.communityManage(c.id))} />
                </View>
              ) : null}
            </View>
          ) : null}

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

          {active ? (
            <Tabs
              options={[{ value: 'channels', label: t('communities.detail.channels') }, { value: 'members', label: t('communities.detail.members') }]}
              value="channels"
              onChange={(v) => { if (v === 'members') router.push(ROUTES.communityMembers(c.id)); }}
            />
          ) : null}

          {c.full && c.rules ? (
            <View style={styles.block}>
              <SectionHeader title={t('communities.detail.rules')} />
              <Text tone="secondary">{c.rules}</Text>
            </View>
          ) : null}

          {c.full && (active || c.visibility === 'public') ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(ROUTES.communityPosts(c.id))} style={styles.channel}>
              <View style={styles.hash}><Icon name="newspaper-outline" size={18} tone="secondary" /></View>
              <View style={styles.chBody}>
                <Text variant="bodyStrong" numberOfLines={1}>{t('posts.community.title')}</Text>
                <Text variant="caption" tone="secondary" numberOfLines={1}>{t('posts.community.entryText')}</Text>
              </View>
              <Icon name="chevron-forward" size={18} tone="muted" />
            </Pressable>
          ) : null}

          {c.full && (active || c.visibility === 'public') ? (
            <View>
              {!active ? <SectionHeader title={t('communities.detail.channels')} /> : null}
              {channels.isPending ? <LoadingState layout="list" count={3} /> : null}
              {channels.data && channels.data.length === 0 ? <Text tone="secondary">{t('communities.detail.noChannels')}</Text> : null}
              {channels.data?.map((ch) => (
                <Pressable key={ch.id} accessibilityRole="button" onPress={() => router.push(ROUTES.communityChannel(c.id, ch.id))} style={styles.channel}>
                  <View style={styles.hash}><Text variant="bodyStrong" tone="secondary" style={{ fontSize: 16 }}>#</Text></View>
                  <View style={styles.chBody}>
                    <Text variant="bodyStrong" numberOfLines={1} style={{ fontWeight: ch.hasUnread ? '700' : '600' }}>{ch.name}</Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>{ch.description ?? td(`communities.channelTypes.${ch.type}`, ch.type)}</Text>
                  </View>
                  {ch.hasUnread ? <View accessibilityLabel={t('communities.detail.unread')} style={styles.dot} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}

          {role !== 'owner' && !isDemoCommunities ? <ReportButton targetKind="community" targetId={c.id} targetName={c.name} /> : null}
        </View>
      </Screen>
    </>
  );
}
