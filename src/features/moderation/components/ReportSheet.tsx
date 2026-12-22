import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, ErrorState, LoadingState, Notice, Sheet, Text, TextField } from '@/shared/components';

import { REPORT_DESCRIPTION_MAX } from '../domain/policy';
import { useModerationUser, useReportReasons, useSubmitReport } from '../hooks/useModeration';
import type { ReportTargetKind } from '../types';
import { useModerationLabels } from './labels';

export interface ReportSheetProps {
  visible: boolean;
  onClose: () => void;
  targetKind: ReportTargetKind;
  targetId: string;
  /** The community (community_member) or room (room_participant) the person was reported in. */
  contextId?: string;
  /** Other messages of the same conversation to keep as evidence (at most 5). */
  evidenceIds?: readonly string[];
  /** Who or what is reported, for the sheet title ("Report Ayşe"). */
  targetName?: string;
}

/**
 * The one report form for every target kind. The reasons come from the server for that kind; the server checks that the reporter can see
 * the target, finds its owner itself and keeps a snapshot as evidence, so a deleted message can still be reviewed.
 */
export function ReportSheet({ visible, onClose, targetKind, targetId, contextId, evidenceIds, targetName }: ReportSheetProps) {
  const t = useT();
  const labels = useModerationLabels();
  const { colors } = useTheme();
  const { live } = useModerationUser();
  const reasons = useReportReasons(targetKind, visible);
  const submit = useSubmitReport();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (!visible) {
      setReason(null);
      setDetails('');
      submit.reset();
    }
    // reset only when the sheet closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const title = targetName ? t('moderation.report.titleNamed', { name: targetName }) : t('moderation.report.title');
  const done = submit.data;

  let body;
  if (!live) {
    body = <Notice tone="info" message={t('moderation.signInRequired')} />;
  } else if (done) {
    body = (
      <View style={{ gap: 12 }}>
        <Notice tone="success" title={done.duplicate ? t('moderation.report.duplicateTitle') : t('moderation.report.sentTitle')}
          message={done.duplicate ? t('moderation.report.duplicateBody') : t('moderation.report.sentBody')} />
        <Button label={t('common.shared.close')} onPress={onClose} fullWidth />
      </View>
    );
  } else if (reasons.isPending) {
    body = <LoadingState layout="list" count={3} />;
  } else if (reasons.isError) {
    body = <ErrorState message={reasons.error.message} onRetry={() => void reasons.refetch()} />;
  } else {
    body = (
      <View style={{ gap: 12 }}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('moderation.report.pickReason')} style={{ gap: 8 }}>
          {reasons.data.map((r) => (
            <Pressable
              key={r.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === r.id }}
              onPress={() => setReason(r.id)}
              style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, borderWidth: 2, borderColor: reason === r.id ? colors.text : 'transparent', backgroundColor: colors.surface }}
            >
              <Text variant="bodyStrong" style={{ fontSize: 13 }}>{labels.reason(r.id)}</Text>
            </Pressable>
          ))}
        </View>
        {submit.isError ? <Notice tone="error" message={submit.error.message} /> : null}
        <Button
          label={t('moderation.report.submit')}
          fullWidth
          height={52}
          disabled={!reason}
          loading={submit.isPending}
          onPress={() => reason && submit.mutate({ targetKind, targetId, reasonId: reason, description: details, contextId, evidenceIds })}
        />
        <TextField
          label={t('moderation.report.detailsLabel')}
          helper={t('moderation.report.detailsHelper')}
          value={details}
          onChangeText={setDetails}
          multiline
          maxLength={REPORT_DESCRIPTION_MAX}
        />
        <Text variant="caption" tone="muted">{t('moderation.report.privacyNote')}</Text>
      </View>
    );
  }

  return <Sheet visible={visible} title={title} onClose={onClose}>{body}</Sheet>;
}

/** A ready-made "Report" button that opens the sheet (for other modules' screens). */
export function ReportButton(props: Omit<ReportSheetProps, 'visible' | 'onClose'> & { compact?: boolean; variant?: 'secondary' | 'ghost' }) {
  const t = useT();
  const { live } = useModerationUser();
  const [open, setOpen] = useState(false);
  const { compact, variant = 'ghost', ...sheet } = props;
  if (!live) return null;
  return (
    <>
      <Button label={t('moderation.report.button')} icon="flag-outline" variant={variant} compact={compact} onPress={() => setOpen(true)} />
      <ReportSheet {...sheet} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
