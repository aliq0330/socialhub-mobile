import { View } from 'react-native';

import { formatRelative, useT } from '@/core/i18n';
import { Badge, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen } from '@/shared/components';

import { LiveOnly, MoreButton } from '../components/Bits';
import { statusTone, useModerationLabels } from '../components/labels';
import { useMyReports } from '../hooks/useModeration';
import { personLabel } from '../services/mappers';

function Body() {
  const t = useT();
  const labels = useModerationLabels();
  const q = useMyReports();
  if (q.isPending) return <LoadingState layout="list" count={4} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const rows = q.data.pages.flat();
  if (rows.length === 0) return <EmptyState icon="flag-outline" title={t('moderation.myReports.empty')} description={t('moderation.myReports.emptyHint')} />;
  return (
    <View style={{ gap: 12 }}>
      <Card padded={false}>
        {rows.map((r) => (
          <ListItem
            key={r.id}
            title={`${labels.kind(r.targetKind)} · ${labels.reason(r.reasonId)}`}
            subtitle={`${r.target ? `${personLabel(r.target)} · ` : ''}${formatRelative(r.createdAt)}`}
            trailing={<Badge label={labels.status(r.status)} tone={statusTone(r.status)} />}
          />
        ))}
      </Card>
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </View>
  );
}

/** What I reported and where each report stands. Nobody's notes or names of other reporters are shown. */
export function MyReportsScreen() {
  const t = useT();
  return (
    <Screen subtitle={t('moderation.myReports.subtitle')}>
      <LiveOnly><Body /></LiveOnly>
    </Screen>
  );
}
