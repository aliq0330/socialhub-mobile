import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Screen, SearchField, Segmented } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, TextPrompt } from '../../components/Bits';
import { REASON_MAX, REASON_MIN } from '../../domain/policy';
import { useAdminCommunities, useAdminRooms, useCloseCommunity, useCloseRoom } from '../../hooks/useAdmin';
import type { StaffRole } from '../../types';

type Tab = 'rooms' | 'communities';

function Rooms() {
  const t = useT();
  const td = useTDynamic();
  const q = useAdminRooms();
  const close = useCloseRoom();
  const [closing, setClosing] = useState<string | null>(null);
  const rows = q.data?.pages.flat() ?? [];
  if (q.isPending) return <LoadingState layout="list" count={5} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  return (
    <>
      {rows.length === 0 ? <EmptyState icon="cube-outline" title={t('moderation.admin.rooms.empty')} /> : (
        <ListGroup>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              icon="cube-outline"
              title={r.name}
              subtitle={[td(`venues.types.${r.venueId}.name`, r.venueId), t('moderation.admin.rooms.people', { count: r.participants }), r.openReports > 0 ? t('moderation.admin.users.openReports', { count: r.openReports }) : null].filter(Boolean).join(' · ')}
              trailing={<IconButton icon="close" label={t('moderation.admin.rooms.close')} onPress={() => setClosing(r.id)} />}
              chevron={false}
              onPress={() => router.push(ROUTES.adminRoom(r.id))}
            />
          ))}
        </ListGroup>
      )}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
      <TextPrompt
        visible={closing !== null}
        title={t('moderation.admin.rooms.close')}
        message={t('moderation.admin.rooms.closeHint')}
        label={t('moderation.restrict.reason')}
        confirmLabel={t('moderation.admin.rooms.close')}
        min={REASON_MIN}
        max={REASON_MAX}
        destructive
        loading={close.isPending}
        error={close.isError ? close.error.message : null}
        onClose={() => { setClosing(null); close.reset(); }}
        onConfirm={(reason) => closing && close.mutate({ roomId: closing, reason }, { onSuccess: () => setClosing(null) })}
      />
    </>
  );
}

function Communities({ role }: { role: StaffRole }) {
  const t = useT();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);
  const list = useAdminCommunities(q);
  const close = useCloseCommunity();
  const [closing, setClosing] = useState<string | null>(null);
  const rows = list.data?.pages.flat() ?? [];
  return (
    <>
      <SearchField value={text} onChangeText={setText} placeholder={t('moderation.admin.communities.search')} />
      {list.isPending ? <LoadingState layout="list" count={5} /> : list.isError ? (
        <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="globe" title={t('moderation.admin.communities.empty')} />
      ) : (
        <ListGroup>
          {rows.map((c) => (
            <ListRow
              key={c.id}
              icon="globe"
              title={c.name}
              subtitle={[t('moderation.admin.communities.members', { count: c.memberCount }), c.closedAt ? t('moderation.admin.communities.closed') : null, c.openReports > 0 ? t('moderation.admin.users.openReports', { count: c.openReports }) : null].filter(Boolean).join(' · ')}
              trailing={role === 'admin' && !c.closedAt ? <IconButton icon="close" label={t('moderation.admin.communities.close')} onPress={() => setClosing(c.id)} /> : undefined}
              chevron={false}
              onPress={() => router.push(ROUTES.adminCommunity(c.id))}
            />
          ))}
        </ListGroup>
      )}
      <MoreButton visible={!!list.hasNextPage} loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} />
      <TextPrompt
        visible={closing !== null}
        title={t('moderation.admin.communities.close')}
        message={t('moderation.admin.communities.closeHint')}
        label={t('moderation.restrict.reason')}
        confirmLabel={t('moderation.admin.communities.close')}
        min={REASON_MIN}
        max={REASON_MAX}
        destructive
        loading={close.isPending}
        error={close.isError ? close.error.message : null}
        onClose={() => { setClosing(null); close.reset(); }}
        onConfirm={(reason) => closing && close.mutate({ communityId: closing, reason }, { onSuccess: () => setClosing(null) })}
      />
    </>
  );
}

function Lists({ role, start }: { role: StaffRole; start: Tab }) {
  const t = useT();
  const [tab, setTab] = useState<Tab>(start);
  return (
    <Screen gap={12}>
      <Stack.Screen options={{ title: t(tab === 'rooms' ? 'moderation.titles.adminRooms' : 'moderation.titles.adminCommunities') }} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[{ value: 'rooms', label: t('moderation.titles.adminRooms') }, { value: 'communities', label: t('moderation.titles.adminCommunities') }]}
      />
      {tab === 'rooms' ? <Rooms /> : <Communities role={role} />}
    </Screen>
  );
}

/** Live rooms and communities in one list; closing asks for a reason and the server records it. */
export function AdminRoomsScreen() {
  return <AdminGate>{(role) => <Lists role={role} start="rooms" />}</AdminGate>;
}

export function AdminCommunitiesScreen() {
  return <AdminGate>{(role) => <Lists role={role} start="communities" />}</AdminGate>;
}
