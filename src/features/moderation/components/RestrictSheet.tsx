import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Button, Chip, Notice, Sheet, Text, TextField } from '@/shared/components';

import { REASON_MAX, REASON_MIN, canRestrict, durationsFor, restrictableKinds } from '../domain/policy';
import { useRestrictUser } from '../hooks/useAdmin';
import type { RestrictionKind, StaffRole } from '../types';
import { useModerationLabels } from './labels';

/** Minutes -> a short translated duration ("1 hour", "7 days", "Permanent"). */
export function useDurationLabel() {
  const t = useT();
  return (m: number | null) => {
    if (m === null) return t('moderation.duration.permanent');
    if (m % 1440 === 0) return t('moderation.duration.days', { count: m / 1440 });
    if (m % 60 === 0) return t('moderation.duration.hours', { count: m / 60 });
    return t('moderation.duration.minutes', { count: m });
  };
}

interface Props {
  visible: boolean;
  onClose: () => void;
  role: StaffRole;
  userId: string;
  targetRole: StaffRole | null;
  reportId?: string | null;
  /** The restriction already chosen when the sheet opens. */
  initialKind?: RestrictionKind;
  onApplied?: () => void;
}

/**
 * Restrict or suspend an account. The choices offered follow the caller's role (moderators: time-limited, never the economy), and the
 * server checks the same rules plus the rank of the target. A suspension also ends the person's sign-in sessions where the server can.
 */
export function RestrictSheet({ visible, onClose, role, userId, targetRole, reportId, initialKind = 'chat', onApplied }: Props) {
  const t = useT();
  const labels = useModerationLabels();
  const duration = useDurationLabel();
  const restrict = useRestrictUser();
  const kinds = restrictableKinds(role);
  const durations = durationsFor(role);
  const [kind, setKind] = useState<RestrictionKind>(initialKind);
  const [minutes, setMinutes] = useState<number | null>(1440);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (visible) setKind(initialKind);
    else {
      setKind(initialKind);
      setMinutes(1440);
      setReason('');
      restrict.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const allowed = canRestrict(role, targetRole, kind, minutes);
  const len = reason.trim().length;
  return (
    <Sheet scroll visible={visible} title={t('moderation.restrict.title')} onClose={onClose}>
      <View style={{ gap: 14 }}>
        <Text variant="overline">{t('moderation.restrict.kind')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {kinds.map((k) => <Chip key={k} label={labels.restriction(k)} selected={kind === k} onPress={() => setKind(k)} />)}
        </View>
        {labels.restrictionHint(kind) ? <Text variant="caption" tone="secondary">{labels.restrictionHint(kind)}</Text> : null}
        <Text variant="overline">{t('moderation.restrict.duration')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {durations.map((m) => <Chip key={String(m)} label={duration(m)} selected={minutes === m} onPress={() => setMinutes(m)} />)}
        </View>
        <TextField label={t('moderation.restrict.reason')} helper={t('moderation.restrict.reasonHelper')} value={reason} onChangeText={setReason} multiline maxLength={REASON_MAX} />
        {!allowed ? <Notice tone="warning" message={t('moderation.restrict.notAllowed')} /> : null}
        {kind === 'suspended' ? <Notice tone="info" message={t('moderation.restrict.suspendNote')} /> : null}
        {restrict.isError ? <Notice tone="error" message={restrict.error.message} /> : null}
        <Button
          label={t('moderation.restrict.confirm')}
          fullWidth
          disabled={!allowed || len < REASON_MIN}
          loading={restrict.isPending}
          onPress={() => restrict.mutate({ userId, kind, minutes, reason, reportId: reportId ?? null }, { onSuccess: () => { onApplied?.(); onClose(); } })}
        />
      </View>
    </Sheet>
  );
}
