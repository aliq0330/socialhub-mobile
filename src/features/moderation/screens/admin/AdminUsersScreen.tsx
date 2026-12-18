import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatRelative, useT } from '@/core/i18n';
import { Badge, Card, EmptyState, ErrorState, LoadingState, Screen, SearchField, Segmented } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, PersonLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { useAdminUsers } from '../../hooks/useAdmin';
import type { UserStatus } from '../../types';

type Filter = 'all' | UserStatus;

function Users() {
  const t = useT();
  const labels = useModerationLabels();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  // search after a short pause, not on every key
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);
  const users = useAdminUsers(q, filter === 'all' ? null : filter);
  const rows = users.data?.pages.flat() ?? [];
  return (
    <Screen>
      <View style={{ gap: 12 }}>
        <SearchField value={text} onChangeText={setText} placeholder={t('moderation.admin.users.search')} />
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('moderation.admin.users.all') },
            { value: 'active', label: labels.userStatus('active') },
            { value: 'restricted', label: labels.userStatus('restricted') },
            { value: 'suspended', label: labels.userStatus('suspended') },
          ]}
        />
      </View>
      {users.isPending ? <LoadingState layout="list" count={5} /> : users.isError ? (
        <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="search-outline" title={t('moderation.admin.users.empty')} />
      ) : (
        <Card padded={false}>
          {rows.map((u) => (
            <PersonLine
              key={u.id}
              person={u}
              subtitle={`${u.username ? `@${u.username} · ` : ''}${formatRelative(u.createdAt)}${u.openReports > 0 ? ` · ${t('moderation.admin.users.openReports', { count: u.openReports })}` : ''}`}
              trailing={u.staffRole ? <Badge label={labels.role(u.staffRole)} tone="primary" /> : u.status !== 'active' ? <Badge label={labels.userStatus(u.status)} tone={u.status === 'suspended' ? 'danger' : 'warning'} /> : undefined}
              onPress={() => router.push(ROUTES.adminUser(u.id))}
            />
          ))}
        </Card>
      )}
      <MoreButton visible={!!users.hasNextPage} loading={users.isFetchingNextPage} onPress={() => void users.fetchNextPage()} />
    </Screen>
  );
}

/** Find any account by name, @username or id; filter by standing. */
export function AdminUsersScreen() {
  return <AdminGate>{() => <Users />}</AdminGate>;
}
