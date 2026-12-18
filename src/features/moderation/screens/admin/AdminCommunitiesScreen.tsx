import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, useT } from '@/core/i18n';
import { Badge, Button, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, SearchField, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, PersonLine, TextPrompt, byLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { REASON_MAX, REASON_MIN } from '../../domain/policy';
import { useAdminCommunities, useAdminCommunity, useCloseCommunity } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { StaffRole } from '../../types';

function Communities() {
  const t = useT();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);
  const list = useAdminCommunities(q);
  const rows = list.data?.pages.flat() ?? [];
  return (
    <Screen refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()}>
      <SearchField value={text} onChangeText={setText} placeholder={t('moderation.admin.communities.search')} />
      {list.isPending ? <LoadingState layout="list" count={5} /> : list.isError ? (
        <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="people-circle-outline" title={t('moderation.admin.communities.empty')} />
      ) : (
        <Card padded={false}>
          {rows.map((c) => (
            <ListItem
              key={c.id}
              title={c.name}
              subtitle={`${personLabel(c.owner)} · ${t('moderation.admin.communities.counts', { members: c.memberCount, staff: c.staff, banned: c.banned })}`}
              trailing={c.closedAt ? <Badge label={t('moderation.admin.communities.closed')} /> : c.openReports > 0 ? <Badge label={String(c.openReports)} tone="warning" icon="flag-outline" /> : undefined}
              onPress={() => router.push(ROUTES.adminCommunity(c.id))}
            />
          ))}
        </Card>
      )}
      <MoreButton visible={!!list.hasNextPage} loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} />
    </Screen>
  );
}

function CommunityDetail({ role, communityId }: { role: StaffRole; communityId: string }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAdminCommunity(communityId);
  const close = useCloseCommunity();
  const [closing, setClosing] = useState(false);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const c = q.data;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card>
        <View style={{ gap: 6 }}>
          <Text variant="subheading">{c.name}</Text>
          <Text variant="caption" tone="secondary">{`/${c.slug} · ${c.visibility} · ${t('moderation.admin.communities.members', { count: c.memberCount })} · ${formatDateTime(c.createdAt)}`}</Text>
          {c.closedAt ? <Badge label={t('moderation.admin.communities.closed')} /> : null}
        </View>
      </Card>
      <Text variant="overline">{t('moderation.admin.communities.staff')}</Text>
      <Card padded={false}>
        {c.staff.map((s) => <PersonLine key={s.id} person={s} subtitle={s.role} onPress={() => router.push(ROUTES.adminUser(s.id))} />)}
      </Card>
      {c.restricted.length > 0 ? <Text variant="overline">{t('moderation.admin.communities.restricted')}</Text> : null}
      {c.restricted.length > 0 ? (
        <Card padded={false}>
          {c.restricted.map((m) => <PersonLine key={m.id} person={m} subtitle={m.status === 'banned' ? t('moderation.admin.communities.banned') : m.mutedUntil ? t('moderation.admin.rooms.mutedUntil', { when: formatDateTime(m.mutedUntil) }) : m.status} />)}
        </Card>
      ) : null}
      <Text variant="overline">{t('moderation.admin.user.actions')}</Text>
      {c.history.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.noActions')}</Text> : (
        <Card padded={false}>
          {c.history.map((a) => <ListItem key={a.id} title={labels.action(a.action)} subtitle={`${a.target ? `${personLabel(a.target)} · ` : ''}${byLine(a.actor, a.createdAt)}`} />)}
        </Card>
      )}
      {role === 'admin' && !c.closedAt ? <Button label={t('moderation.admin.communities.close')} icon="close-circle-outline" variant="secondary" onPress={() => setClosing(true)} /> : null}
      <TextPrompt
        visible={closing}
        title={t('moderation.admin.communities.close')}
        message={t('moderation.admin.communities.closeHint')}
        label={t('moderation.restrict.reason')}
        confirmLabel={t('moderation.admin.communities.close')}
        min={REASON_MIN}
        max={REASON_MAX}
        destructive
        loading={close.isPending}
        error={close.isError ? close.error.message : null}
        onClose={() => { setClosing(false); close.reset(); }}
        onConfirm={(reason) => close.mutate({ communityId, reason }, { onSuccess: () => setClosing(false) })}
      />
    </Screen>
  );
}

/** Communities with their owners, staff, bans and open reports (search by name or slug). */
export function AdminCommunitiesScreen() {
  return <AdminGate>{() => <Communities />}</AdminGate>;
}

/** One community: staff, banned and muted members, moderation history; admins can close it. */
export function AdminCommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminGate>{(role) => <CommunityDetail role={role} communityId={String(id ?? '')} />}</AdminGate>;
}
