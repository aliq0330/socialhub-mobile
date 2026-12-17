import { useT } from '@/core/i18n';
import { ActionMenu } from '@/shared/components';

export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'violence', 'sexual', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Picks why a message is reported. The reasons are the ones the database accepts. */
export function ReportModal({ visible, onClose, onPick }: { visible: boolean; onClose(): void; onPick(reason: ReportReason): void }) {
  const t = useT();
  const labels: Record<ReportReason, string> = {
    spam: t('messages.actions.reasonSpam'), harassment: t('messages.actions.reasonHarassment'), hate: t('messages.actions.reasonHate'),
    violence: t('messages.actions.reasonViolence'), sexual: t('messages.actions.reasonSexual'), other: t('messages.actions.reasonOther'),
  };
  return (
    <ActionMenu
      visible={visible}
      title={t('messages.actions.reportTitle')}
      onClose={onClose}
      actions={REPORT_REASONS.map((reason) => ({ key: reason, label: labels[reason], onPress: () => onPick(reason) }))}
    />
  );
}
