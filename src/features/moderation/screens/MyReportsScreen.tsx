import { formatDayLabel, useT } from '@/core/i18n';
import { Badge, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen, type BadgeTone } from '@/shared/components';

import { LiveOnly, MoreButton } from '../components/Bits';
import { useModerationLabels } from '../components/labels';
import { useMyReports } from '../hooks/useModeration';
import type { ReportStatus } from '../types';

/** What a report's state means to the person who sent it. */
function outcome(status: ReportStatus): { key: 'review' | 'done' | 'rejected'; tone: BadgeTone } {
  if (status === 'action_taken') return { key: 'done', tone: 'live' };
  if (status === 'dismissed' || status === 'closed') return { key: 'rejected', tone: 'neutral' };
  return { key: 'review', tone: 'warning' };
}

function Body() {
  const t = useT();
  const labels = useModerationLabels();
  const q = useMyReports();
  if (q.isPending) return <LoadingState layout="list" count={4} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const rows = q.data.pages.flat();
  if (rows.length === 0) return <EmptyState icon="flag" title={t('moderation.myReports.empty')} description={t('moderation.myReports.emptyHint')} />;
  return (
    <>
      <ListGroup>
        {rows.map((r) => {
          const state = outcome(r.status);
          return (
            <ListRow
              key={r.id}
              icon="flag"
              title={t('moderation.myReports.title', { kind: labels.kind(r.targetKind) })}
              subtitle={`${formatDayLabel(r.createdAt)} · ${labels.reasonShort(r.reasonId)}`}
              trailing={<Badge label={t(`moderation.myReports.state.${state.key}`)} tone={state.tone} />}
            />
          );
        })}
      </ListGroup>
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </>
  );
}

/** What I reported and where each report stands. Nobody's notes or names of other reporters are shown. */
export function MyReportsScreen() {
  return (
    <Screen gap={12}>
      <LiveOnly><Body /></LiveOnly>
    </Screen>
  );
}
