import { Modal, Pressable } from 'react-native';

import { useT } from '@/core/i18n';
import { Text } from '@/shared/components';
import { useStyles, type Theme } from '@/core/theme';

const createStyles = (t: Theme) => ({
  backdrop: { flex: 1, backgroundColor: t.colors.overlay, justifyContent: 'flex-end' as const },
  sheet: { backgroundColor: t.colors.surface, borderTopLeftRadius: t.radius.xl, borderTopRightRadius: t.radius.xl, padding: t.spacing.lg, paddingBottom: t.spacing.xxxl, gap: t.spacing.xs },
  item: { minHeight: t.layout.minTouchTarget, justifyContent: 'center' as const },
});

export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'violence', 'sexual', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Picks why a message is reported. The reasons are the ones the database accepts. */
export function ReportModal({ visible, onClose, onPick }: { visible: boolean; onClose(): void; onPick(reason: ReportReason): void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const labels: Record<ReportReason, string> = {
    spam: t('messages.actions.reasonSpam'), harassment: t('messages.actions.reasonHarassment'), hate: t('messages.actions.reasonHate'),
    violence: t('messages.actions.reasonViolence'), sexual: t('messages.actions.reasonSexual'), other: t('messages.actions.reasonOther'),
  };
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('messages.actions.close')}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <Text variant="heading" style={{ marginBottom: 4 }}>{t('messages.actions.reportTitle')}</Text>
          {REPORT_REASONS.map((reason) => (
            <Pressable key={reason} accessibilityRole="button" style={styles.item} onPress={() => { onPick(reason); onClose(); }}>
              <Text variant="bodyStrong">{labels[reason]}</Text>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
