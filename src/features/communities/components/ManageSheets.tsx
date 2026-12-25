import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { formatDate, useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { Button, Chip, Icon, IconButton, ListGroup, ListRow, LoadMore, Photo, Segmented, Sheet, Text, TextField, Toggle } from '@/shared/components';

import { CATEGORY_VENUES } from '../domain/mappers';
import { communityService } from '../services';
import {
  CATEGORIES,
  type ChannelType,
  type Community,
  type CommunityCategory,
  type CommunityChannel,
  type CommunityImage,
  type CommunityInvite,
  type CommunityReport,
  type CommunityVisibility,
} from '../types';

import { pickCommunityImage } from './pickImage';

export type Run = (action: Promise<{ ok: true } | { ok: false; error: { message: string } }>, success?: string) => Promise<boolean>;

export const VISIBILITIES: readonly CommunityVisibility[] = ['public', 'private', 'invite_only'];
const CHANNEL_TYPES: readonly ChannelType[] = ['text', 'announcement', 'voice', 'event', 'media'];
const chips = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

function Body({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
      {children}
    </ScrollView>
  );
}

/** Name, description, rules, category, who can join and the two pictures. */
export function EditCommunitySheet({ visible, community, coverUrl, logoUrl, busy, onClose, run, onProblem }: {
  visible: boolean;
  community: Community;
  coverUrl?: string;
  logoUrl?: string;
  busy: boolean;
  onClose: () => void;
  run: Run;
  onProblem: (text: string) => void;
}) {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('other');
  const [visibility, setVisibility] = useState<CommunityVisibility>('public');
  const [discoverable, setDiscoverable] = useState(true);
  const [cover, setCover] = useState<CommunityImage | null>(null);
  const [logo, setLogo] = useState<CommunityImage | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(community.name);
    setDescription(community.description ?? '');
    setRules(community.rules ?? '');
    setCategory(community.category);
    setVisibility(community.visibility);
    setCover(null);
    setLogo(null);
  }, [visible, community]);

  const pick = async (aspect: [number, number], set: (image: CommunityImage) => void) => {
    const picked = await pickCommunityImage(aspect);
    if (picked === 'invalid') onProblem(t('communities.create.imageInvalid'));
    else if (picked) set(picked);
  };
  const save = async () => {
    setSending(true);
    const paths: { coverPath?: string; avatarPath?: string } = {};
    for (const [image, key] of [[cover, 'coverPath'], [logo, 'avatarPath']] as const) {
      if (!image) continue;
      const uploaded = await communityService.uploadImage(community.id, image);
      if (!uploaded.ok) {
        setSending(false);
        return onProblem(t('communities.create.imageFailed'));
      }
      paths[key] = uploaded.value;
    }
    const ok = await run(
      communityService.update(community.id, { name: name.trim(), description: description.trim() || null, rules: rules.trim() || null, category, visibility, discoverable, ...paths }),
      t('communities.manage.saved'),
    );
    setSending(false);
    if (ok) onClose();
  };

  return (
    <Sheet visible={visible} title={t('communities.manage.edit')} onClose={onClose}>
      <Body>
        <Pressable accessibilityRole="button" accessibilityLabel={t('communities.manage.changeCover')} onPress={() => void pick([16, 9], setCover)}>
          <Photo
            source={cover ? { uri: cover.uri } : coverUrl ? { uri: coverUrl } : venueCardArt(CATEGORY_VENUES[community.category])}
            style={{ width: '100%', height: 120, borderRadius: 24 }}
          />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('communities.create.logo')} onPress={() => void pick([1, 1], setLogo)} style={{ alignSelf: 'center', width: 72, height: 72, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
          {logo || logoUrl ? (
            <Photo source={{ uri: logo?.uri ?? logoUrl }} style={{ width: 72, height: 72 }} />
          ) : (
            <Icon name="image" size={24} color={colors.textSecondary} />
          )}
        </Pressable>
        <TextField label={t('communities.create.name')} value={name} onChangeText={setName} maxLength={50} />
        <TextField label={t('communities.create.description')} value={description} onChangeText={setDescription} multiline maxLength={500} />
        <TextField label={t('communities.create.rules')} value={rules} onChangeText={setRules} multiline maxLength={2000} />
        <Text variant="bodyStrong">{t('communities.create.category')}</Text>
        <View style={chips}>{CATEGORIES.map((k) => <Chip key={k} label={td(`communities.categories.${k}`, k)} selected={category === k} onPress={() => setCategory(k)} />)}</View>
        <Text variant="bodyStrong">{t('communities.create.visibility')}</Text>
        <Segmented<CommunityVisibility>
          options={VISIBILITIES.map((v) => ({ value: v, label: td(`communities.visibility.${v}`, v) }))}
          value={visibility}
          onChange={setVisibility}
        />
        {visibility === 'public' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <Text style={{ flex: 1 }}>{t('communities.create.discoverable')}</Text>
            <Toggle value={discoverable} onValueChange={setDiscoverable} accessibilityLabel={t('communities.create.discoverable')} />
          </View>
        ) : null}
        <Button label={t('communities.manage.save')} fullWidth loading={busy || sending} disabled={name.trim().length < 2} onPress={() => void save()} />
      </Body>
    </Sheet>
  );
}

export function ChannelsSheet({ visible, communityId, channels, busy, onClose, run, onDelete }: {
  visible: boolean;
  communityId: string;
  channels: readonly CommunityChannel[];
  busy: boolean;
  onClose: () => void;
  run: Run;
  onDelete: (channel: CommunityChannel) => void;
}) {
  const t = useT();
  const td = useTDynamic();
  const [name, setName] = useState('');
  const [type, setType] = useState<ChannelType>('text');
  const add = async () => {
    const result = communityService.createChannel(communityId, { name: name.trim().toLowerCase(), type });
    if (await run(result.then((r) => (r.ok ? { ok: true as const } : r)))) setName('');
  };
  return (
    <Sheet visible={visible} title={t('communities.manage.channels')} onClose={onClose}>
      <Body>
        {channels.length > 0 ? (
          <ListGroup>
            {channels.map((ch) => (
              <ListRow
                key={ch.id}
                icon="messages"
                title={`# ${ch.name}`}
                subtitle={td(`communities.channelTypes.${ch.type}`, ch.type)}
                trailing={<IconButton icon="trash" label={t('communities.manage.deleteChannel')} onPress={() => onDelete(ch)} />}
              />
            ))}
          </ListGroup>
        ) : null}
        <TextField label={t('communities.manage.channelName')} helper={t('communities.manage.channelNameHint')} value={name} onChangeText={setName} autoCapitalize="none" maxLength={40} />
        <View style={chips}>{CHANNEL_TYPES.map((k) => <Chip key={k} label={td(`communities.channelTypes.${k}`, k)} selected={type === k} onPress={() => setType(k)} />)}</View>
        <Button label={t('communities.manage.addChannel')} fullWidth disabled={name.trim().length < 1} loading={busy} onPress={() => void add()} />
      </Body>
    </Sheet>
  );
}

/** A paged list as these sheets need it (`usePaged`). */
type MoreOf<T> = { data: readonly T[] | undefined; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage(): unknown };

/** What each role may do, the way to change one, and the invite links. */
export function RolesSheet({ visible, invites, canInvite, onClose, onMembers, onCreateInvite, onRevoke }: {
  visible: boolean;
  invites: MoreOf<CommunityInvite>;
  canInvite: boolean;
  onClose: () => void;
  onMembers: () => void;
  onCreateInvite: () => void;
  onRevoke: (inviteId: string) => void;
}) {
  const t = useT();
  return (
    <Sheet visible={visible} title={t('communities.manage.roles')} onClose={onClose}>
      <Body>
        <ListGroup>
          <ListRow icon="star" title={t('communities.members.founder')} subtitle={t('communities.manage.roleOwner')} />
          <ListRow icon="shield" title={t('messages.group.roleAdmin')} subtitle={t('communities.manage.roleAdmin')} />
          <ListRow icon="flag" title={t('messages.group.roleModerator')} subtitle={t('communities.manage.roleModerator')} />
          <ListRow icon="people" title={t('messages.group.roleMember')} subtitle={t('communities.manage.roleMember')} />
        </ListGroup>
        <Button label={t('communities.manage.changeRoles')} variant="secondary" fullWidth onPress={onMembers} />
        {canInvite ? (
          <>
            <Text variant="bodyStrong" accessibilityRole="header">{t('communities.manage.invites')}</Text>
            {invites.data?.length === 0 ? <Text tone="secondary">{t('communities.manage.noInvites')}</Text> : null}
            {invites.data && invites.data.length > 0 ? (
              <ListGroup>
                {invites.data.map((i) => (
                  <ListRow
                    key={i.id}
                    title={i.revokedAt ? t('communities.manage.revoked') : t('communities.manage.active')}
                    subtitle={[i.expiresAt ? t('communities.manage.inviteExpires', { date: formatDate(i.expiresAt, 'medium') }) : '', i.usesLeft !== null ? t('communities.manage.inviteUses', { count: i.usesLeft }) : ''].filter(Boolean).join(' · ')}
                    trailing={i.revokedAt ? undefined : <Button compact variant="ghost" label={t('communities.manage.revoke')} onPress={() => onRevoke(i.id)} />}
                    chevron={false}
                  />
                ))}
              </ListGroup>
            ) : null}
            <LoadMore query={invites} compact />
            <Button label={t('communities.manage.createInvite')} fullWidth onPress={onCreateInvite} />
          </>
        ) : null}
      </Body>
    </Sheet>
  );
}

export function ReportsSheet({ visible, reports, onClose, onResolve }: {
  visible: boolean;
  reports: MoreOf<CommunityReport>;
  onClose: () => void;
  onResolve: (reportId: string, dismiss: boolean) => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} title={t('communities.manage.reports')} onClose={onClose}>
      <Body>
        {reports.data?.length === 0 ? <Text tone="secondary">{t('communities.manage.noReports')}</Text> : null}
        {(reports.data ?? []).map((r) => (
          <View key={r.id} style={{ padding: 14, borderRadius: 24, backgroundColor: colors.surface, gap: 8 }}>
            <Text>{t('communities.manage.reportLine', { reporter: r.reporterName ?? '?', sender: r.senderName ?? '?', channel: r.channelName ?? '?', reason: r.reason })}</Text>
            {r.messageContent ? <Text variant="caption" tone="secondary" numberOfLines={3}>{r.messageContent}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button compact flex label={t('communities.manage.resolve')} onPress={() => onResolve(r.id, false)} />
              <Button compact flex variant="secondary" label={t('communities.manage.dismiss')} onPress={() => onResolve(r.id, true)} />
            </View>
          </View>
        ))}
        <LoadMore query={reports} compact />
      </Body>
    </Sheet>
  );
}
