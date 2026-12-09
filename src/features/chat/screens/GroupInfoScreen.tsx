import * as Linking from 'expo-linking';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, Share, Switch, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useCurrentUserId } from '@/features/account/public';
import { useFriendsList } from '@/features/friends';
import { Avatar, Button, ErrorState, Icon, ListItem, LoadingState, Notice, Screen, SectionHeader, Text, TextField } from '@/shared/components';
import { useTheme } from '@/core/theme';

import { assignableRoles, can, outranks } from '../domain/permissions';
import { MAX_DESCRIPTION, MAX_GROUP_TITLE } from '../domain/validation';
import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import { chatKeys, useConversationDetail } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ConversationMember, GroupInvite, GroupRole } from '../types';
import { useEffect } from 'react';

type Result = Promise<{ ok: true } | { ok: false; error: { message: string } }>;

/** Members, roles, invite links and settings of one group. Every action is checked again by the server. */
export function GroupInfoScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const me = useCurrentUserId();
  const detail = useConversationDetail(conversationId);
  const friends = useFriendsList();
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [adding, setAdding] = useState<string[]>([]);
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [media, setMedia] = useState<import('../types').Attachment[]>([]);
  const urls = useAttachmentUrls(media);

  const data = detail.data;
  const role = data?.myRole ?? null;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
    void queryClient.invalidateQueries({ queryKey: chatKeys.conversationsAll() });
  };
  const run = async (action: Result, success?: string) => {
    setMessage(null);
    const r = await action;
    if (!r.ok) setMessage({ tone: 'error', text: r.error.message });
    else {
      if (success) setMessage({ tone: 'success', text: success });
      refresh();
    }
    return r.ok;
  };

  const loadInvites = async () => {
    if (!can('group', role, 'manage_invites')) return;
    const r = await chatServices.chat.listInvites(conversationId);
    if (r.ok) setInvites(r.value);
  };
  useEffect(() => {
    void loadInvites();
    void chatServices.chat.listMedia(conversationId, 'image').then((r) => r.ok && setMedia(r.value.flatMap((m) => m.attachments).slice(0, 12)));
    // `role` decides whether invites are visible; everything else is per conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, role]);

  if (detail.isPending) return <LoadingState layout="list" count={4} />;
  if (detail.isError || !data) return <ErrorState message={detail.error?.message} onRetry={() => void detail.refetch()} />;

  const memberIds = new Set(data.members.map((m) => m.userId));
  const addable = (friends.data ?? []).filter((f) => !memberIds.has(f.userId));
  const roleLabel = (r: GroupRole) => ({ owner: t('messages.group.roleOwner'), admin: t('messages.group.roleAdmin'), moderator: t('messages.group.roleModerator'), member: t('messages.group.roleMember') })[r];
  const confirm = (head: string, body: string, ok: () => void) =>
    Alert.alert(head, body, [{ text: t('common.shared.cancel'), style: 'cancel' }, { text: t('messages.group.confirm'), style: 'destructive', onPress: ok }]);

  const createInvite = async () => {
    const r = await chatServices.chat.createInvite(conversationId);
    if (!r.ok) return setMessage({ tone: 'error', text: r.error.message });
    setMessage({ tone: 'success', text: t('messages.group.inviteCreated') });
    void loadInvites();
    // The token exists only now; the server keeps just its hash.
    await Share.share({ message: Linking.createURL(ROUTES.chatJoin(r.value)) });
    return undefined;
  };

  const memberActions = (m: ConversationMember) => {
    const items: Array<{ label: string; run: () => void; danger?: boolean }> = [];
    if (m.userId === me) return items;
    const canAct = outranks(role, m.role);
    for (const r of assignableRoles('group', role)) {
      if (r !== m.role && canAct) items.push({ label: r === 'admin' ? t('messages.group.makeAdmin') : r === 'moderator' ? t('messages.group.makeModerator') : t('messages.group.makeMember'), run: () => void run(chatServices.chat.setRole(conversationId, m.userId, r)) });
    }
    if (can('group', role, 'mute_members') && canAct) {
      items.push({ label: m.mutedUntil && new Date(m.mutedUntil) > new Date() ? t('messages.group.unmute') : t('messages.group.mute1h'), run: () => void run(chatServices.chat.muteMember(conversationId, m.userId, m.mutedUntil && new Date(m.mutedUntil) > new Date() ? 0 : 60)) });
      items.push({ label: t('messages.group.mute24h'), run: () => void run(chatServices.chat.muteMember(conversationId, m.userId, 1440)) });
    }
    if (can('group', role, 'transfer_ownership')) items.push({ label: t('messages.group.transfer'), run: () => confirm(t('messages.group.transferTitle'), t('messages.group.transferText'), () => void run(chatServices.chat.transferOwnership(conversationId, m.userId))) });
    if (can('group', role, 'remove_members') && canAct) items.push({ label: t('messages.group.remove'), danger: true, run: () => void run(chatServices.chat.removeMember(conversationId, m.userId)) });
    return items;
  };

  return (
    <Screen subtitle={data.maxMembers ? t('messages.group.capacity', { count: data.maxMembers }) : undefined}>
      <Stack.Screen options={{ title: data.title ?? t('messages.group.infoTitle') }} />
      {message ? <Notice tone={message.tone} message={message.text} /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}><Icon name="notifications-off-outline" size={20} tone="secondary" /><Text variant="bodyStrong">{t('messages.group.muteChat')}</Text></View>
        <Switch value={data.isMuted} onValueChange={(v) => void run(chatServices.chat.setState(conversationId, { muted: v }))} trackColor={{ true: colors.primary }} accessibilityLabel={t('messages.group.muteChat')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}><Icon name="pin-outline" size={20} tone="secondary" /><Text variant="bodyStrong">{t('messages.group.pinChat')}</Text></View>
        <Switch value={data.isPinned} onValueChange={(v) => void run(chatServices.chat.setState(conversationId, { pinned: v }))} trackColor={{ true: colors.primary }} accessibilityLabel={t('messages.group.pinChat')} />
      </View>

      {can('group', role, 'edit_info') ? (
        <View style={{ gap: 12 }}>
          <TextField label={t('messages.group.nameLabel')} value={title ?? data.title ?? ''} onChangeText={setTitle} maxLength={MAX_GROUP_TITLE} />
          <TextField label={t('messages.group.descriptionLabel')} value={description ?? data.description ?? ''} onChangeText={setDescription} maxLength={MAX_DESCRIPTION} multiline />
          <Button label={t('messages.group.saveChanges')} variant="secondary" disabled={title === null && description === null} onPress={() => void run(chatServices.chat.updateGroup(conversationId, { title: title ?? undefined, description: description ?? undefined }), t('messages.group.saved')).then((ok) => { if (ok) { setTitle(null); setDescription(null); } })} />
        </View>
      ) : data.description ? <Text tone="secondary">{data.description}</Text> : null}

      <SectionHeader title={t('messages.group.membersTitle', { count: data.members.length })} />
      {data.members.map((m) => {
        const actions = memberActions(m);
        const open = menuFor === m.userId;
        return (
          <View key={m.userId}>
            <ListItem
              title={m.displayName ?? m.username}
              subtitle={roleLabel(m.role) + (m.mutedUntil && new Date(m.mutedUntil) > new Date() ? ` · ${t('messages.group.muted')}` : '')}
              leading={<Avatar name={m.displayName ?? m.username} uri={m.avatarUrl} size={40} />}
              trailing={actions.length ? <Icon name={open ? 'chevron-up' : 'ellipsis-horizontal'} size={20} tone="secondary" /> : undefined}
              onPress={actions.length ? () => setMenuFor(open ? null : m.userId) : undefined}
            />
            {open ? actions.map((a) => (
              <Pressable key={a.label} accessibilityRole="button" onPress={() => { setMenuFor(null); a.run(); }} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 52 }}>
                <Text variant="bodyStrong" tone={a.danger ? 'danger' : 'accent'}>{a.label}</Text>
              </Pressable>
            )) : null}
          </View>
        );
      })}

      {can('group', role, 'add_members') && addable.length > 0 ? (
        <View style={{ gap: 4 }}>
          <SectionHeader title={t('messages.group.addMembers')} />
          {addable.map((f) => (
            <ListItem key={f.userId} title={f.displayName ?? f.username} subtitle={`@${f.username}`} leading={<Avatar name={f.displayName ?? f.username} uri={f.avatarUrl} size={36} />}
              trailing={<Icon name={adding.includes(f.userId) ? 'checkmark-circle' : 'ellipse-outline'} size={24} tone={adding.includes(f.userId) ? 'accent' : 'muted'} />}
              onPress={() => setAdding((cur) => (cur.includes(f.userId) ? cur.filter((x) => x !== f.userId) : [...cur, f.userId]))} />
          ))}
          <Button label={`${t('messages.group.addMembers')} (${adding.length})`} variant="secondary" disabled={adding.length === 0} onPress={() => void run(chatServices.chat.addMembers(conversationId, adding)).then((ok) => { if (ok) setAdding([]); })} />
        </View>
      ) : null}

      {can('group', role, 'manage_invites') ? (
        <View style={{ gap: 8 }}>
          <SectionHeader title={t('messages.group.invites')} />
          {invites.length === 0 ? <Text variant="caption" tone="muted">{t('messages.group.noInvites')}</Text> : null}
          {invites.map((i) => (
            <ListItem key={i.id} title={i.revokedAt ? t('messages.group.inviteRevoked') : t('messages.group.inviteActive')}
              subtitle={[i.expiresAt ? t('messages.group.inviteExpires', { date: formatDate(i.expiresAt, 'medium') }) : '', i.usesLeft !== null ? t('messages.group.inviteUses', { count: i.usesLeft }) : ''].filter(Boolean).join(' · ')}
              trailing={i.revokedAt ? undefined : <Button label={t('messages.group.revoke')} compact variant="ghost" onPress={() => void run(chatServices.chat.revokeInvite(i.id)).then(() => loadInvites())} />} />
          ))}
          <Button label={t('messages.group.createInvite')} icon="link-outline" variant="secondary" onPress={() => void createInvite()} />
        </View>
      ) : null}

      {media.length ? (
        <View style={{ gap: 8 }}>
          <SectionHeader title={t('messages.group.mediaTitle')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {media.map((a) => (urls[attachmentKey(a)] ? <Image key={a.id} source={{ uri: urls[attachmentKey(a)] }} accessibilityLabel={a.name} style={{ width: 88, height: 88, borderRadius: 8, backgroundColor: colors.border }} /> : null))}
          </View>
        </View>
      ) : null}

      <Button label={t('messages.group.leave')} variant="secondary" icon="exit-outline" onPress={() => confirm(t('messages.group.leaveTitle'), t('messages.group.leaveText'), () => void chatServices.chat.leaveGroup(conversationId).then((r) => { if (r.ok) { refresh(); router.replace(ROUTES.messages); } else setMessage({ tone: 'error', text: r.error.message }); }))} />
      {can('group', role, 'delete_group') ? (
        <Button label={t('messages.group.close')} variant="ghost" icon="trash-outline" onPress={() => confirm(t('messages.group.closeTitle'), t('messages.group.closeText'), () => void chatServices.chat.closeGroup(conversationId).then((r) => { if (r.ok) { refresh(); router.replace(ROUTES.messages); } else setMessage({ tone: 'error', text: r.error.message }); }))} />
      ) : null}
    </Screen>
  );
}
