import * as Linking from 'expo-linking';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Share, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { useFriendsList } from '@/features/friends';
import { ReportSheet } from '@/features/moderation';
import { ActionMenu, Avatar, Badge, Button, Check, ErrorState, IconBox, ListGroup, ListRow, LoadingState, Notice, Screen, Sheet, Text, TextField, Toggle, type MenuAction } from '@/shared/components';

import { ConversationFace } from '../components/ConversationRow';
import { assignableRoles, can, outranks } from '../domain/permissions';
import { MAX_DESCRIPTION, MAX_GROUP_TITLE } from '../domain/validation';
import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import { chatKeys, useConversationDetail } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { Attachment, ConversationMember, GroupInvite, GroupRole } from '../types';

type Result = Promise<{ ok: true } | { ok: false; error: { message: string } }>;
type Open = 'add' | 'invites' | 'media' | 'edit' | 'report' | null;

const MEDIA_LIMIT = 50;

/** Members, invite links, shared media and settings of one group. Every action is checked again by the server. */
export function GroupInfoScreen({ conversationId }: { conversationId: string }) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const me = useCurrentUserId();
  const detail = useConversationDetail(conversationId);
  const friends = useFriendsList();
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [sheet, setSheet] = useState<Open>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [adding, setAdding] = useState<string[]>([]);
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [member, setMember] = useState<ConversationMember | null>(null);
  const [media, setMedia] = useState<Attachment[]>([]);
  const [viewing, setViewing] = useState<Attachment | null>(null);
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
    void chatServices.chat.listMedia(conversationId).then((r) => r.ok && setMedia(r.value.flatMap((m) => m.attachments).slice(0, MEDIA_LIMIT)));
    // `role` decides whether invites are visible; everything else is per conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, role]);

  if (detail.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (detail.isError || !data) return <Screen><ErrorState message={detail.error?.message} onRetry={() => void detail.refetch()} /></Screen>;

  const name = data.title ?? t('messages.group.infoTitle');
  const memberIds = new Set(data.members.map((m) => m.userId));
  const addable = (friends.data ?? []).filter((f) => !memberIds.has(f.userId));
  const roleLabel = (r: GroupRole) => ({ owner: t('messages.group.roleOwner'), admin: t('messages.group.roleAdmin'), moderator: t('messages.group.roleModerator'), member: t('messages.group.roleMember') })[r];
  const confirm = (head: string, body: string, ok: () => void) =>
    Alert.alert(head, body, [{ text: t('common.shared.cancel'), style: 'cancel' }, { text: t('messages.group.confirm'), style: 'destructive', onPress: ok }]);
  const leftTo = (r: { ok: boolean; error?: { message: string } }) => {
    if (r.ok) {
      refresh();
      router.replace(ROUTES.messages);
    } else setMessage({ tone: 'error', text: r.error?.message ?? '' });
  };

  const createInvite = async () => {
    const r = await chatServices.chat.createInvite(conversationId);
    if (!r.ok) return setMessage({ tone: 'error', text: r.error.message });
    setSheet(null);
    setMessage({ tone: 'success', text: t('messages.group.inviteCreated') });
    void loadInvites();
    // The token exists only now; the server keeps just its hash.
    await Share.share({ message: Linking.createURL(ROUTES.chatJoin(r.value)) });
    return undefined;
  };

  const memberActions = (m: ConversationMember): MenuAction[] => {
    const items: MenuAction[] = [{ key: 'profile', label: t('messages.group.viewProfile'), icon: 'profile', onPress: () => router.push(ROUTES.user(m.username)) }];
    const canAct = outranks(role, m.role);
    for (const r of assignableRoles('group', role)) {
      if (r !== m.role && canAct) items.push({ key: r, label: r === 'admin' ? t('messages.group.makeAdmin') : r === 'moderator' ? t('messages.group.makeModerator') : t('messages.group.makeMember'), onPress: () => void run(chatServices.chat.setRole(conversationId, m.userId, r)) });
    }
    if (can('group', role, 'mute_members') && canAct) {
      const muted = m.mutedUntil !== null && m.mutedUntil !== undefined && new Date(m.mutedUntil) > new Date();
      items.push({ key: 'mute1', label: muted ? t('messages.group.unmute') : t('messages.group.mute1h'), onPress: () => void run(chatServices.chat.muteMember(conversationId, m.userId, muted ? 0 : 60)) });
      items.push({ key: 'mute24', label: t('messages.group.mute24h'), onPress: () => void run(chatServices.chat.muteMember(conversationId, m.userId, 1440)) });
    }
    if (can('group', role, 'transfer_ownership')) items.push({ key: 'transfer', label: t('messages.group.transfer'), onPress: () => confirm(t('messages.group.transferTitle'), t('messages.group.transferText'), () => void run(chatServices.chat.transferOwnership(conversationId, m.userId))) });
    if (can('group', role, 'remove_members') && canAct) items.push({ key: 'remove', label: t('messages.group.remove'), danger: true, onPress: () => void run(chatServices.chat.removeMember(conversationId, m.userId)) });
    return items;
  };

  return (
    <Screen gap={12}>
      <Stack.Screen options={{ title: '' }} />
      {message ? <Notice tone={message.tone} message={message.text} /> : null}

      <View style={{ alignItems: 'center', gap: 8 }}>
        <ConversationFace conversation={{ id: conversationId, type: data.type, title: name, avatarUrl: null, otherUserId: null }} size={96} />
        <Text variant="heading" accessibilityRole="header" style={{ marginTop: 4, fontSize: 24, lineHeight: 30, fontWeight: '800', textAlign: 'center' }}>
          {name}
        </Text>
        <Text variant="caption" tone="secondary">
          {t('messages.room.members', { count: data.members.length })}
        </Text>
        {data.description ? (
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {data.description}
          </Text>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {can('group', role, 'add_members') || can('group', role, 'manage_invites') ? <Button label={t('messages.group.invite')} icon="plus" variant="secondary" height={48} flex onPress={() => setSheet('add')} /> : null}
        <Button label={t('messages.group.search')} icon="search" variant="secondary" height={48} flex onPress={() => router.push(ROUTES.chatSearch(conversationId))} />
      </View>

      <ListGroup>
        <ListRow icon="bell" title={t('messages.group.muteChat')} subtitle={t('messages.group.muteHint')} trailing={<Toggle value={data.isMuted} onValueChange={(v) => void run(chatServices.chat.setState(conversationId, { muted: v }))} accessibilityLabel={t('messages.group.muteChat')} />} />
        <ListRow icon="image" title={t('messages.group.mediaTitle')} subtitle={t('messages.group.mediaCount', { count: media.length })} onPress={() => setSheet('media')} />
        {can('group', role, 'manage_invites') ? <ListRow icon="copy" title={t('messages.group.invites')} subtitle={t('messages.group.shownOnce')} onPress={() => setSheet('invites')} /> : null}
      </ListGroup>

      <ListGroup title={t('messages.group.members')}>
        {data.members.map((m) => (
          <ListRow
            key={m.userId}
            leading={<Avatar name={m.displayName ?? m.username} userId={m.userId} uri={m.avatarUrl} size={44} />}
            title={m.displayName ?? m.username}
            subtitle={[m.userId === me ? t('messages.group.you') : `@${m.username}`, m.mutedUntil && new Date(m.mutedUntil) > new Date() ? t('messages.group.muted') : null].filter(Boolean).join(' · ')}
            trailing={m.role === 'member' ? undefined : <Badge label={roleLabel(m.role)} />}
            chevron={false}
            onPress={m.userId === me ? undefined : () => setMember(m)}
          />
        ))}
      </ListGroup>

      <ListGroup>
        <ListRow icon="flag" title={t('messages.group.report')} onPress={() => setSheet('report')} />
        <ListRow icon="close" danger title={t('messages.group.leave')} chevron={false} onPress={() => confirm(t('messages.group.leaveTitle'), t('messages.group.leaveText'), () => void chatServices.chat.leaveGroup(conversationId).then(leftTo))} />
      </ListGroup>

      <ListGroup>
        <ListRow icon="pin" title={t('messages.group.pinChat')} trailing={<Toggle value={data.isPinned} onValueChange={(v) => void run(chatServices.chat.setState(conversationId, { pinned: v }))} accessibilityLabel={t('messages.group.pinChat')} />} />
        {can('group', role, 'edit_info') ? <ListRow icon="pen" title={t('messages.group.edit')} onPress={() => setSheet('edit')} /> : null}
        {can('group', role, 'delete_group') ? <ListRow icon="trash" danger title={t('messages.group.close')} chevron={false} onPress={() => confirm(t('messages.group.closeTitle'), t('messages.group.closeText'), () => void chatServices.chat.closeGroup(conversationId).then(leftTo))} /> : null}
      </ListGroup>

      <Sheet scroll visible={sheet === 'add'} title={t('messages.group.invite')} onClose={() => setSheet(null)}>
        {can('group', role, 'add_members') && addable.length > 0 ? (
          <>
            <ListGroup>
              {addable.map((f) => (
                <ListRow
                  key={f.userId}
                  leading={<Avatar name={f.displayName ?? f.username} userId={f.userId} uri={f.avatarUrl} size={44} />}
                  title={f.displayName ?? f.username}
                  subtitle={`@${f.username}`}
                  trailing={<Check checked={adding.includes(f.userId)} kind="radio" size={26} />}
                  onPress={() => setAdding((cur) => (cur.includes(f.userId) ? cur.filter((x) => x !== f.userId) : [...cur, f.userId]))}
                />
              ))}
            </ListGroup>
            <Button label={`${t('messages.group.addMembers')} (${adding.length})`} disabled={adding.length === 0} onPress={() => void run(chatServices.chat.addMembers(conversationId, adding)).then((ok) => { if (ok) { setAdding([]); setSheet(null); } })} />
          </>
        ) : null}
        {can('group', role, 'manage_invites') ? <Button label={t('messages.group.createInvite')} icon="link-outline" variant="secondary" onPress={() => void createInvite()} /> : null}
      </Sheet>

      <Sheet scroll visible={sheet === 'invites'} title={t('messages.group.invites')} onClose={() => setSheet(null)}>
        {invites.length === 0 ? <Text variant="caption" tone="muted">{t('messages.group.noInvites')}</Text> : (
          <ListGroup>
            {invites.map((i) => (
              <ListRow
                key={i.id}
                title={i.revokedAt ? t('messages.group.inviteRevoked') : t('messages.group.inviteActive')}
                subtitle={[i.expiresAt ? t('messages.group.inviteExpires', { date: formatDate(i.expiresAt, 'medium') }) : '', i.usesLeft !== null ? t('messages.group.inviteUses', { count: i.usesLeft }) : ''].filter(Boolean).join(' · ')}
                trailing={i.revokedAt ? undefined : <Button label={t('messages.group.revoke')} compact variant="secondary" onPress={() => void run(chatServices.chat.revokeInvite(i.id)).then(() => loadInvites())} />}
              />
            ))}
          </ListGroup>
        )}
        <Button label={t('messages.group.createInvite')} icon="link-outline" onPress={() => void createInvite()} />
      </Sheet>

      <Sheet scroll visible={sheet === 'media'} title={t('messages.group.mediaTitle')} onClose={() => { setSheet(null); setViewing(null); }}>
        {media.length === 0 ? <Text variant="caption" tone="muted">{t('messages.group.noMedia')}</Text> : null}
        {viewing && urls[attachmentKey(viewing)] ? (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('common.shared.close')} onPress={() => setViewing(null)}>
            <Image source={{ uri: urls[attachmentKey(viewing)] }} resizeMode="contain" style={{ width: '100%', height: 420, borderRadius: 20 }} />
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {media.map((a) =>
              a.mime.startsWith('image/') && urls[attachmentKey(a)] ? (
                <Pressable key={a.id} accessibilityRole="imagebutton" accessibilityLabel={a.name} onPress={() => setViewing(a)}>
                  <Image source={{ uri: urls[attachmentKey(a)] }} style={{ width: 104, height: 104, borderRadius: 16, backgroundColor: colors.surfaceSecondary }} />
                </Pressable>
              ) : (
                <Pressable key={a.id} accessibilityRole="link" accessibilityLabel={a.name} onPress={() => urls[attachmentKey(a)] && void Linking.openURL(urls[attachmentKey(a)]!)} style={{ width: 104, height: 104, borderRadius: 16, padding: 8, gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSecondary }}>
                  <IconBox icon={a.mime.startsWith('video/') ? 'play' : a.mime.startsWith('audio/') ? 'mic' : 'document-outline'} size={44} />
                  <Text variant="caption" numberOfLines={1}>{a.name}</Text>
                </Pressable>
              ),
            )}
          </View>
        )}
      </Sheet>

      <Sheet scroll visible={sheet === 'edit'} title={t('messages.group.edit')} onClose={() => setSheet(null)}>
        <TextField label={t('messages.group.nameLabel')} value={title ?? data.title ?? ''} onChangeText={setTitle} maxLength={MAX_GROUP_TITLE} />
        <TextField label={t('messages.group.descriptionLabel')} value={description ?? data.description ?? ''} onChangeText={setDescription} maxLength={MAX_DESCRIPTION} multiline />
        <Button label={t('messages.group.saveChanges')} disabled={title === null && description === null} onPress={() => void run(chatServices.chat.updateGroup(conversationId, { title: title ?? undefined, description: description ?? undefined }), t('messages.group.saved')).then((ok) => { if (ok) { setTitle(null); setDescription(null); setSheet(null); } })} />
      </Sheet>

      <ActionMenu visible={member !== null} title={member ? (member.displayName ?? member.username) : undefined} actions={member ? memberActions(member) : []} onClose={() => setMember(null)} />
      <ReportSheet visible={sheet === 'report'} onClose={() => setSheet(null)} targetKind="conversation" targetId={conversationId} />
    </Screen>
  );
}
