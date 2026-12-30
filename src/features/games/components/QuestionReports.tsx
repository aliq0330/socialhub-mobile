import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useT } from '@/core/i18n';
import { Button, ListGroup, ListRow, Notice } from '@/shared/components';

import { questionDone, questionReports } from '../services/questionReports';

const KEY = ['games', 'questionReports'] as const;

/** On the staff's page of the games: questions of Bil Bakalım that players called wrong. Taken off the list once somebody has looked at them. */
export function QuestionReports() {
  const t = useT();
  const client = useQueryClient();
  const list = useQuery({ queryKey: KEY, queryFn: questionReports, retry: 1 });
  const done = useMutation({ mutationFn: questionDone, onSuccess: () => client.invalidateQueries({ queryKey: KEY }) });
  const error = list.error ?? done.error;
  if (error) return <Notice tone="error" title={t('games.reports.title')} message={error.message} />;
  if (!list.data?.length) return null;
  return (
    <ListGroup title={t('games.reports.title')}>
      {list.data.map((r) => (
        <ListRow
          key={r.question} icon="flag" title={r.question} subtitle={t('games.reports.people', { count: r.people })}
          actions={<Button compact variant="secondary" label={t('games.reports.done')} loading={done.isPending && done.variables === r.question} onPress={() => done.mutate(r.question)} />}
        />
      ))}
    </ListGroup>
  );
}
