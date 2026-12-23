import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { ActionMenu, Avatar, Badge, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Notice, Screen, SearchField, Sheet } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { useModerationLabels } from '../../components/labels';
import { useAdminUsers, useSetStaffRole, useStaffList } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { Person, StaffRole } from '../../types';

/** Find an account to give a role to. */
function Finder({ onPick }: { onPick: (p: Person) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);
  const users = useAdminUsers(q, null);
  const rows = (users.data?.pages[0] ?? []).filter((u) => !u.staffRole).slice(0, 8);
  return (
    <View style={{ gap: 12 }}>
      <SearchField value={text} onChangeText={setText} placeholder={t('moderation.admin.users.search')} />
      {users.isError ? <Notice tone="error" message={users.error.message} /> : null}
      <ListGroup>
        {rows.map((u) => (
          <ListRow key={u.id} leading={<Avatar name={personLabel(u)} uri={u.avatarUrl} userId={u.id} size={44} />} title={personLabel(u)} subtitle={u.username ? `@${u.username}` : undefined} chevron={false} onPress={() => onPick(u)} />
        ))}
      </ListGroup>
    </View>
  );
}

function Staff({ role }: { role: StaffRole }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useStaffList();
  const setRole = useSetStaffRole();
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Person | null>(null);
  if (q.isPending) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen options={{ headerRight: role === 'admin' ? () => <IconButton icon="plus" variant="solid" label={t('moderation.admin.staff.add')} onPress={() => setAdding(true)} /> : undefined }} />
      {setRole.isError ? <Notice tone="error" message={setRole.error.message} /> : null}
      {q.data.length === 0 ? <EmptyState icon="shield" title={t('moderation.admin.staff.empty')} /> : (
        <ListGroup>
          {q.data.map((s) => (
            <ListRow key={s.id} leading={<Avatar name={personLabel(s)} uri={s.avatarUrl} userId={s.id} size={44} />} title={personLabel(s)} subtitle={s.username ? `@${s.username}` : undefined}
              trailing={<Badge label={labels.role(s.role)} tone={s.role === 'admin' ? 'primary' : 'neutral'} />} chevron={false} onPress={() => router.push(ROUTES.adminUser(s.id))} />
          ))}
        </ListGroup>
      )}
      <Notice icon="shield" message={t('moderation.admin.staff.hint')} />
      <Sheet scroll visible={adding} title={t('moderation.admin.staff.add')} onClose={() => setAdding(false)}>
        <Finder onPick={(p) => { setAdding(false); setPicked(p); }} />
      </Sheet>
      <ActionMenu
        visible={picked !== null}
        title={picked ? personLabel(picked) : ''}
        onClose={() => setPicked(null)}
        actions={(['moderator', 'support', 'admin'] as const).map((r) => ({ key: r, label: labels.role(r), onPress: () => picked && setRole.mutate({ userId: picked.id, role: r }) }))}
      />
    </Screen>
  );
}

/** Platform staff and their roles. Admins add people here; the first admin is added by SQL (docs/PHASE-9-TRUST-SAFETY.md). */
export function AdminStaffScreen() {
  return <AdminGate min="support">{(role) => <Staff role={role} />}</AdminGate>;
}
