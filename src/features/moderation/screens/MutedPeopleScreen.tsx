import { formatRelative, useT } from '@/core/i18n';
import { Button, Card, EmptyState, ErrorState, LoadingState, Notice, Screen } from '@/shared/components';

import { LiveOnly, PersonLine } from '../components/Bits';
import { useMutedPeople, useSetMuted } from '../hooks/useModeration';

function Body() {
  const t = useT();
  const q = useMutedPeople();
  const setMuted = useSetMuted();
  if (q.isPending) return <LoadingState layout="list" count={3} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  if (q.data.length === 0) return <EmptyState icon="notifications-off-outline" title={t('moderation.muted.empty')} description={t('moderation.muted.emptyHint')} />;
  return (
    <>
      {setMuted.isError ? <Notice tone="error" message={setMuted.error.message} /> : null}
      <Card padded={false}>
        {q.data.map((p) => (
          <PersonLine
            key={p.id}
            person={p}
            subtitle={t('moderation.muted.since', { when: formatRelative(p.mutedAt) })}
            trailing={<Button label={t('moderation.mute.unmute')} compact variant="secondary" disabled={setMuted.isPending} onPress={() => setMuted.mutate({ userId: p.id, muted: false })} />}
          />
        ))}
      </Card>
    </>
  );
}

/** People whose messages and mentions do not notify me. They are not told; blocking is a separate, stronger tool. */
export function MutedPeopleScreen() {
  const t = useT();
  return (
    <Screen subtitle={t('moderation.muted.subtitle')}>
      <LiveOnly><Body /></LiveOnly>
    </Screen>
  );
}
