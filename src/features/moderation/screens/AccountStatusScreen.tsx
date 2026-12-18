import { useState } from 'react';
import { View } from 'react-native';

import { formatDateTime, formatRelative, useT } from '@/core/i18n';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { LiveOnly, TextPrompt } from '../components/Bits';
import { useModerationLabels } from '../components/labels';
import { APPEAL_MAX, APPEAL_MIN, canAppeal } from '../domain/policy';
import { useModerationHistory, useSubmitAppeal } from '../hooks/useModeration';
import type { Restriction } from '../types';

function RestrictionCard({ r, onAppeal }: { r: Restriction; onAppeal: (r: Restriction) => void }) {
  const t = useT();
  const labels = useModerationLabels();
  const appeal = r.appeal;
  return (
    <Card>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text variant="subheading" style={{ flexShrink: 1 }}>{labels.restriction(r.kind)}</Text>
          <Badge label={r.active ? t('moderation.status2.active') : r.revokedAt ? t('moderation.status2.lifted') : t('moderation.status2.ended')} tone={r.active ? 'warning' : 'neutral'} />
        </View>
        {labels.restrictionHint(r.kind) ? <Text variant="caption" tone="secondary">{labels.restrictionHint(r.kind)}</Text> : null}
        <Text variant="body">{t('moderation.accountStatus.reason', { reason: r.reason })}</Text>
        <Text variant="caption" tone="secondary">
          {r.endsAt ? t('moderation.accountStatus.period', { from: formatDateTime(r.startsAt), to: formatDateTime(r.endsAt) }) : t('moderation.accountStatus.permanentSince', { from: formatDateTime(r.startsAt) })}
        </Text>
        {r.revokedAt ? <Text variant="caption" tone="secondary">{t('moderation.accountStatus.liftedAt', { when: formatRelative(r.revokedAt) })}</Text> : null}
        {appeal ? (
          <Notice
            tone={appeal.status === 'approved' ? 'success' : appeal.status === 'rejected' ? 'warning' : 'info'}
            title={t(`moderation.appeal.status.${appeal.status}`)}
            message={appeal.decision ?? t('moderation.appeal.waiting')}
          />
        ) : null}
        {canAppeal(r) ? <Button label={t('moderation.appeal.button')} variant="secondary" compact onPress={() => onAppeal(r)} /> : null}
      </View>
    </Card>
  );
}

function Body() {
  const t = useT();
  const q = useModerationHistory();
  const appeal = useSubmitAppeal();
  const [target, setTarget] = useState<Restriction | null>(null);
  if (q.isPending) return <LoadingState layout="list" count={2} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const active = q.data.filter((r) => r.active);
  const past = q.data.filter((r) => !r.active);
  return (
    <View style={{ gap: 16 }}>
      {active.length === 0 ? (
        <EmptyState icon="shield-checkmark-outline" title={t('moderation.accountStatus.goodTitle')} description={t('moderation.accountStatus.goodBody')} />
      ) : (
        active.map((r) => <RestrictionCard key={r.id} r={r} onAppeal={setTarget} />)
      )}
      {past.length > 0 ? <Text variant="overline">{t('moderation.accountStatus.history')}</Text> : null}
      {past.map((r) => <RestrictionCard key={r.id} r={r} onAppeal={setTarget} />)}
      <TextPrompt
        visible={target !== null}
        title={t('moderation.appeal.title')}
        message={t('moderation.appeal.body')}
        label={t('moderation.appeal.label')}
        confirmLabel={t('moderation.appeal.submit')}
        min={APPEAL_MIN}
        max={APPEAL_MAX}
        loading={appeal.isPending}
        error={appeal.isError ? appeal.error.message : null}
        onClose={() => { setTarget(null); appeal.reset(); }}
        onConfirm={(body) => target && appeal.mutate({ restrictionId: target.id, body }, { onSuccess: () => setTarget(null) })}
      />
    </View>
  );
}

/** My account standing: restrictions in force, their reason and end, past ones, and the appeal for each. Works while suspended. */
export function AccountStatusScreen() {
  const t = useT();
  return (
    <Screen subtitle={t('moderation.accountStatus.subtitle')}>
      <LiveOnly><Body /></LiveOnly>
    </Screen>
  );
}
