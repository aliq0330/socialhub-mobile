import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Skeleton } from './Skeleton';
import { Text } from './Text';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  center: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: t.spacing.md,
    paddingVertical: 40,
    paddingHorizontal: t.spacing.xxl,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.surfaceSecondary,
  },
  centerText: { textAlign: 'center' as const },
  description: { textAlign: 'center' as const, fontSize: 13, lineHeight: 20 },
  action: {},
  skeletonRow: { flexDirection: 'row' as const, gap: t.spacing.md },
});

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon = 'sparkles-outline', title, description, actionLabel, onAction }: EmptyStateProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="summary">
      <View style={styles.iconWrap}>
        <Icon name={icon} size={20} color={colors.textSecondary} />
      </View>
      <Text variant="subheading" style={[styles.centerText, { fontSize: 18, lineHeight: 24 }]}>
        {title}
      </Text>
      {description ? (
        <Text variant="body" tone="secondary" style={styles.description}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <Button label={actionLabel} onPress={onAction} height={48} />
        </View>
      ) : null}
    </View>
  );
}

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title,
  message,
  onRetry,
}: ErrorStateProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="alert">
      <View style={styles.iconWrap}>
        <Icon name="cloud-offline-outline" size={20} color={colors.danger} />
      </View>
      <Text variant="subheading" style={[styles.centerText, { fontSize: 18, lineHeight: 24 }]}>
        {title ?? t('common.errorState.somethingWentWrong')}
      </Text>
      <Text variant="body" tone="secondary" style={styles.description}>
        {message ?? t('common.errorState.weCouldLoadContentCheck')}
      </Text>
      {onRetry ? (
        <View style={styles.action}>
          <Button label={t('common.shared.tryAgain')} onPress={onRetry} icon="refresh" variant="secondary" compact />
        </View>
      ) : null}
    </View>
  );
}

interface LoadingStateProps {
  /** Number of skeleton cards. */
  count?: number;
  /** `row` mimics a horizontal carousel; `list` mimics stacked rows. */
  layout?: 'row' | 'list';
}

export function LoadingState({ count = 3, layout = 'row' }: LoadingStateProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const items = Array.from({ length: count }, (_, i) => i);
  if (layout === 'list') {
    return (
      <View style={{ gap: 12 }} accessibilityLabel={t('common.loadingState.loading')} accessibilityRole="progressbar">
        {items.map((i) => (
          <Skeleton key={i} height={72} radius={24} />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.skeletonRow} accessibilityLabel={t('common.loadingState.loading')} accessibilityRole="progressbar">
      {items.map((i) => (
        <Skeleton key={i} width={220} height={140} radius={24} />
      ))}
    </View>
  );
}
