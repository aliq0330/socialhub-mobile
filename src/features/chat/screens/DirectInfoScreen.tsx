import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useBlockUser, useFriendPlaces, useFriendsAmong, useRelationship, useUnblockUser } from '@/features/friends';
import { ReportSheet } from '@/features/moderation';
import { ActionMenu, Icon, IconButton, ListGroup, ListRow, Notice, Screen, StatCell, Text, type IconName, type MenuAction } from '@/shared/components';

import { ChatLookSheet } from '../components/ChatLookSheet';
import { ConversationFace } from '../components/ConversationRow';
import { SharedContent } from '../components/SharedContent';
import { useChatPersonSections } from '../messageCards';
import { useOverview, useSetConversationState } from '../hooks/chatQueries';
import type { ConversationState } from '../services/chatService';
import type { ConversationDetail, ConversationMember } from '../types';

function RoundAction({ icon, label, on = false, onPress }: { icon: IconName; label: string; on?: boolean; onPress(): void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: 'center', gap: 7, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.primary : colors.surfaceRaised }}>
        <Icon name={icon} size={24} color={on ? colors.onPrimary : colors.text} />
      </View>
      <Text variant="captionStrong" numberOfLines={2} style={{ textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

/** What is between me and one other person: who they are, what we share, how the chat looks and what I can do about it. */
export function DirectInfoScreen({ detail, other }: { detail: ConversationDetail; other: ConversationMember }) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState<'look' | 'menu' | 'report' | null>(null);
  const overview = useOverview(detail.id);
  const friends = useFriendsAmong([other.userId]);
  const places = useFriendPlaces();
  const relationship = useRelationship(other.userId);
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const state = useSetConversationState(detail.id);
  const sections = useChatPersonSections();

  const name = other.displayName ?? other.username;
  const online = friends.data?.[0]?.online === true;
  const here = [places[other.userId]?.here, online ? t('messages.room.online') : null].filter(Boolean).join(' · ');
  const blocked = relationship.data?.relation === 'blocked';
  const o = overview.data;
  const together = o?.games?.count ? ROUTES.gamesTogether(other.userId) : ROUTES.games;
  const problem = state.error ?? block.error ?? unblock.error;
  const change = (next: ConversationState) => state.mutate(next);
  const askBlock = () =>
    Alert.alert(t('messages.person.blockTitle', { name }), t('messages.person.blockText'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('messages.person.block'), style: 'destructive', onPress: () => block.mutate(other.userId) },
    ]);

  const options: MenuAction[] = [
    { key: 'pin', icon: 'pin', label: detail.isPinned ? t('messages.list.unpin') : t('messages.list.pin'), onPress: () => change({ pinned: !detail.isPinned }) },
    { key: 'archive', icon: 'archive-outline', label: detail.isArchived ? t('messages.list.unarchive') : t('messages.list.archive'), onPress: () => change({ archived: !detail.isArchived }) },
    ...(blocked
      ? [{ key: 'unblock', icon: 'unlock' as const, label: t('common.shared.unblock'), onPress: () => unblock.mutate(other.userId) }]
      : relationship.data && relationship.data.relation !== 'unavailable'
        ? [{ key: 'block', icon: 'ban' as const, label: t('messages.person.block'), danger: true, onPress: askBlock }]
        : []),
    { key: 'report', icon: 'flag', label: t('messages.group.report'), danger: true, onPress: () => setOpen('report') },
  ];

  return (
    <Screen gap={16}>
      <Stack.Screen options={{ title: '', headerRight: () => <IconButton icon="search" label={t('messages.room.searchInChat')} onPress={() => router.push(ROUTES.chatSearch(detail.id))} /> }} />
      {problem ? <Notice tone="error" message={problem.message} /> : null}

      <View style={{ alignItems: 'center', gap: 4, paddingTop: 8 }}>
        <ConversationFace conversation={{ id: detail.id, type: 'direct', title: name, avatarUrl: other.avatarUrl, otherUserId: other.userId }} size={112} ring={online} />
        <Text variant="heading" accessibilityRole="header" numberOfLines={2} style={{ marginTop: 8, fontSize: 24, lineHeight: 30, fontWeight: '800', textAlign: 'center' }}>{name}</Text>
        <Text variant="caption" tone="secondary">@{other.username}</Text>
        {blocked ? <Text variant="captionStrong" tone="danger">{t('messages.person.blocked')}</Text> : here ? <Text variant="captionStrong" style={{ color: online ? colors.success : colors.textSecondary }}>{here}</Text> : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 6 }}>
        <RoundAction icon="palette" label={t('messages.person.customise')} onPress={() => setOpen('look')} />
        <RoundAction icon="profile" label={t('messages.person.profile')} onPress={() => router.push(ROUTES.user(other.username))} />
        <RoundAction icon={detail.isMuted ? 'bell-off' : 'bell'} on={detail.isMuted} label={detail.isMuted ? t('messages.list.unmute') : t('messages.list.mute')} onPress={() => change({ muted: !detail.isMuted })} />
        <RoundAction icon="more" label={t('messages.person.options')} onPress={() => setOpen('menu')} />
      </View>

      {o ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <StatCell value={formatNumber(o.messages)} label={t('messages.person.statMessages')} />
            <StatCell value={formatNumber(o.media)} label={t('messages.person.statMedia')} />
            {o.games ? <StatCell value={formatNumber(o.games.count)} label={t('messages.person.statGames')} onPress={() => router.push(together)} /> : null}
          </View>
          {sections.map(({ id, component: Section }) => <Section key={id} userId={other.userId} />)}
          <ListGroup>
            {o.games ? (
              <ListRow
                icon="gamepad"
                title={o.games.count > 0 ? t('messages.person.score', { me: o.games.aheadMe, other: o.games.aheadOther, name }) : t('messages.person.noGames')}
                subtitle={o.games.count > 0 ? t('messages.person.scoreText') : t('messages.person.noGamesText')}
                onPress={() => router.push(together)}
              />
            ) : null}
            {o.friendsSince ? <ListRow icon="people" title={t('messages.person.friendsSince')} subtitle={formatDate(o.friendsSince, 'long')} /> : null}
            {o.firstAt ? <ListRow icon="messages" title={t('messages.person.firstMessage')} subtitle={formatDate(o.firstAt, 'long')} /> : null}
          </ListGroup>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <Text variant="bodyStrong" accessibilityRole="header">{t('messages.shared.title')}</Text>
        <SharedContent conversationId={detail.id} closed={detail.closedAt !== null || blocked} />
      </View>

      <ChatLookSheet conversationId={detail.id} look={detail.look} visible={open === 'look'} onClose={() => setOpen(null)} />
      {/* The menu closes itself before it acts, so "report" can open the next sheet. */}
      <ActionMenu visible={open === 'menu'} title={name} actions={options} onClose={() => setOpen(null)} />
      <ReportSheet visible={open === 'report'} onClose={() => setOpen(null)} targetKind="user" targetId={other.userId} />
    </Screen>
  );
}
