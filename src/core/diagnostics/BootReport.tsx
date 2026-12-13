import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { useBootStore } from './bootStore';
import { diedDuringLaunch, trailReport } from './bootTrail';

const createStyles = (t: Theme) => ({
  wrap: { position: 'absolute' as const, left: 0, right: 0, top: 0, paddingHorizontal: t.spacing.md, zIndex: 1000 },
  card: {
    backgroundColor: t.colors.surface,
    borderColor: t.colors.warning,
    borderWidth: 1,
    borderRadius: t.radius.lg,
    padding: t.spacing.md,
    gap: t.spacing.xs,
  },
  actions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, marginTop: t.spacing.xs },
});

/**
 * Shown at the top of every screen when the previous launch closed by itself during start-up: the last stages it reached and
 * the last error, so the owner can copy or photograph it (there is no device log). Closing it hides it for this launch.
 */
export function BootReport() {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const previous = useBootStore((s) => s.previous);
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);
  if (hidden || !previous || !diedDuringLaunch(previous)) return null;
  const stage = previous.stages[previous.stages.length - 1] ?? '-';
  return (
    <View style={[styles.wrap, { top: insets.top + 8 }]} pointerEvents="box-none">
      <View style={styles.card}>
        <Text variant="bodyStrong">{t('common.bootReport.title')}</Text>
        <Text variant="caption" tone="secondary">
          {t('common.bootReport.stage', { stage })}
        </Text>
        {previous.error ? (
          <Text variant="caption" tone="danger" numberOfLines={4}>
            {t('common.bootReport.error', { message: previous.error.message })}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('common.bootReport.hint')}
        </Text>
        <View style={styles.actions}>
          <Button
            compact
            variant="secondary"
            icon="copy-outline"
            label={copied ? t('common.bootReport.copied') : t('common.bootReport.copy')}
            onPress={() => {
              void Clipboard.setStringAsync(trailReport(previous))
                .then(() => setCopied(true))
                .catch(() => {});
            }}
          />
          <Button compact variant="ghost" label={t('common.shared.close')} onPress={() => setHidden(true)} />
        </View>
      </View>
    </View>
  );
}
