import { formatDate, useT } from '@/core/i18n';
import { Avatar, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen } from '@/shared/components';

import { LiveOnly } from '../components/Bits';
import { useMutedPeople, useSetMuted } from '../hooks/useModeration';
import { personLabel } from '../services/mappers';
import type { MutedPerson } from '../types';

const DAY = 86_400_000;

function Body() {
  const t = useT();
  const q = useMutedPeople();
  const setMuted = useSetMuted();
  if (q.isPending) return <LoadingState layout="list" count={3} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const left = (p: MutedPerson) =>
    p.expiresAt
      ? t('moderation.muted.daysLeft', { count: Math.max(1, Math.ceil((new Date(p.expiresAt).getTime() - Date.now()) / DAY)) })
      : t('moderation.muted.since', { when: formatDate(p.mutedAt, 'dayMonth') });
  return (
    <>
      {setMuted.isError ? <Notice tone="error" message={setMuted.error.message} /> : null}
      {q.data.length > 0 ? (
        <ListGroup>
          {q.data.map((p) => (
            <ListRow
              key={p.id}
              leading={<Avatar name={personLabel(p)} uri={p.avatarUrl} userId={p.id} size={44} />}
              title={personLabel(p)}
              subtitle={left(p)}
              trailing={<Button label={t('moderation.mute.open')} compact variant="secondary" disabled={setMuted.isPending} onPress={() => setMuted.mutate({ userId: p.id, muted: false })} />}
            />
          ))}
        </ListGroup>
      ) : null}
      <EmptyState
        icon="bell"
        title={q.data.length === 0 ? t('moderation.muted.empty') : t('moderation.muted.noOneElse')}
        description={t('moderation.muted.emptyHint')}
      />
    </>
  );
}

/** People whose messages and mentions do not notify me. They are not told; blocking is a separate, stronger tool. */
export function MutedPeopleScreen() {
  return (
    <Screen gap={12}>
      <LiveOnly><Body /></LiveOnly>
    </Screen>
  );
}
