import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { ActionMenu, Avatar, Badge, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen, SearchField } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { AdminTabs } from '../../components/AdminTabs';
import { MoreButton } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useAdminUsers } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { UserStatus } from '../../types';

type Filter = 'all' | UserStatus;
const FILTERS: readonly Filter[] = ['all', 'active', 'restricted', 'suspended'];

function Users() {
  const t = useT();
  const labels = useModerationLabels();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [choosing, setChoosing] = useState(false);
  // search after a short pause, not on every key
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);
  const users = useAdminUsers(q, filter === 'all' ? null : filter);
  const rows = users.data?.pages.flat() ?? [];
  const filterName = (f: Filter) => (f === 'all' ? t('moderation.admin.users.all') : labels.userStatus(f));
  return (
    <Screen gap={12}>
      <AdminTabs on="users" />
      <SearchField value={text} onChangeText={setText} placeholder={t('moderation.admin.users.search')} />
      {users.isPending ? <LoadingState layout="list" count={5} /> : users.isError ? (
        <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="search" title={t('moderation.admin.users.empty')} />
      ) : (
        <ListGroup>
          {rows.map((u) => (
            <ListRow
              key={u.id}
              leading={<Avatar name={personLabel(u)} uri={u.avatarUrl} userId={u.id} size={44} />}
              title={personLabel(u)}
              subtitle={u.username ? `@${u.username}` : undefined}
              trailing={u.staffRole
                ? <Badge label={labels.role(u.staffRole)} tone="primary" />
                : <Badge label={labels.userStatus(u.status)} tone={u.status === 'suspended' ? 'danger' : u.status === 'restricted' ? 'warning' : 'live'} />}
              chevron={false}
              onPress={() => router.push(ROUTES.adminUser(u.id))}
            />
          ))}
        </ListGroup>
      )}
      <MoreButton visible={!!users.hasNextPage} loading={users.isFetchingNextPage} onPress={() => void users.fetchNextPage()} />
      <Button label={t('moderation.admin.users.filter', { name: filterName(filter) })} icon="sliders" variant="ghost" onPress={() => setChoosing(true)} />
      <ActionMenu
        visible={choosing}
        title={t('moderation.admin.users.filterTitle')}
        onClose={() => setChoosing(false)}
        actions={FILTERS.map((f) => ({ key: f, label: filterName(f), selected: f === filter, onPress: () => setFilter(f) }))}
      />
    </Screen>
  );
}

/** Find any account by name, @username, e-mail address or id; filter by standing. */
export function AdminUsersScreen() {
  return <AdminGate min="support">{() => <Users />}</AdminGate>;
}
