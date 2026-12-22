import { useState } from 'react';

import { formatDate, formatDateTime, useT } from '@/core/i18n';
import { Badge, Button, Card, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';

import { LiveOnly } from '../components/Bits';
import { useModerationLabels } from '../components/labels';
import { APPEAL_MAX, APPEAL_MIN, canAppeal } from '../domain/policy';
import { useModerationHistory, useSubmitAppeal } from '../hooks/useModeration';
import type { Restriction } from '../types';

/** One restriction in force: what is limited and until when, why, and the appeal. */
function Active({ r }: { r: Restriction }) {
  const t = useT();
  const labels = useModerationLabels();
  const submit = useSubmitAppeal();
  const [text, setText] = useState('');
  const appeal = r.appeal;
  const what = r.endsAt
    ? t('moderation.accountStatus.until', { what: labels.restriction(r.kind), to: formatDateTime(r.endsAt) })
    : t('moderation.accountStatus.permanent', { what: labels.restriction(r.kind) });
  return (
    <>
      <Notice tone="error" icon="flag" message={what} />
      <Card>
        <Text variant="caption" tone="secondary">{t('moderation.accountStatus.why')}</Text>
        <Text variant="body" style={{ marginTop: 4 }}>{r.reason}</Text>
      </Card>
      {appeal ? (
        <Notice
          tone={appeal.status === 'approved' ? 'success' : appeal.status === 'rejected' ? 'warning' : 'info'}
          title={t(`moderation.appeal.status.${appeal.status}`)}
          message={appeal.decision ?? t('moderation.appeal.waiting')}
        />
      ) : null}
      {canAppeal(r) ? (
        <>
          <TextField label={t('moderation.appeal.label')} value={text} onChangeText={setText} multiline maxLength={APPEAL_MAX} helper={t('moderation.common.lengthHint', { min: APPEAL_MIN, max: APPEAL_MAX })} />
          {submit.isError ? <Notice tone="error" message={submit.error.message} /> : null}
          <Button label={t('moderation.appeal.submit')} fullWidth disabled={text.trim().length < APPEAL_MIN} loading={submit.isPending} onPress={() => submit.mutate({ restrictionId: r.id, body: text.trim() })} />
        </>
      ) : null}
    </>
  );
}

function Body() {
  const t = useT();
  const labels = useModerationLabels();
  const q = useModerationHistory();
  if (q.isPending) return <LoadingState layout="list" count={2} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const active = q.data.filter((r) => r.active);
  const past = q.data.filter((r) => !r.active);
  return (
    <>
      {active.length === 0 ? <Notice tone="success" title={t('moderation.accountStatus.goodTitle')} message={t('moderation.accountStatus.goodBody')} /> : null}
      {active.map((r) => <Active key={r.id} r={r} />)}
      {past.length > 0 ? (
        <ListGroup title={t('moderation.accountStatus.history')}>
          {past.map((r) => (
            <ListRow
              key={r.id}
              icon="shield"
              title={labels.restriction(r.kind)}
              subtitle={`${formatDate(r.startsAt, 'dayMonth')} · ${r.reason}`}
              trailing={<Badge label={r.revokedAt ? t('moderation.status2.lifted') : t('moderation.status2.ended')} tone="neutral" />}
            />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}

/** My account standing: restrictions in force, their reason and end, past ones, and the appeal for each. Works while suspended. */
export function AccountStatusScreen() {
  return (
    <Screen gap={12}>
      <LiveOnly><Body /></LiveOnly>
    </Screen>
  );
}
