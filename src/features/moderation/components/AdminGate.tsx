import type { ReactNode } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Card, EmptyState, ErrorState, LoadingState, Screen, Text } from '@/shared/components';

import { useModerationUser, useStaffRole } from '../hooks/useModeration';
import type { StaffRole } from '../types';
import { SignInRequired } from './Bits';

/**
 * Shows a staff screen only to someone the server calls staff. This is presentation only: every admin function checks the role again on
 * the server, records refusals as security events, and a moderator calling an admin-only function gets "forbidden".
 */
export function AdminGate({ min = 'moderator', children }: { min?: StaffRole; children: (role: StaffRole) => ReactNode }) {
  const t = useT();
  const { live } = useModerationUser();
  const role = useStaffRole();
  if (!live) return <Screen><SignInRequired /></Screen>;
  if (role.isPending) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  if (role.isError) return <Screen><ErrorState message={role.error.message} onRetry={() => void role.refetch()} /></Screen>;
  if (!role.data || (min === 'admin' && role.data !== 'admin')) {
    return <Screen><EmptyState icon="lock-closed-outline" title={t('moderation.admin.noAccessTitle')} description={t('moderation.admin.noAccessBody')} /></Screen>;
  }
  return <>{children(role.data)}</>;
}

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  cell: { flexGrow: 1, flexBasis: '45%' as const, minWidth: 140 },
});

/** A wrapping grid of number + label tiles (the dashboard, economy overview). */
export function StatGrid({ items }: { items: ReadonlyArray<{ key: string; label: string; value: number; onPress?: () => void }> }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.grid}>
      {items.map((i) => (
        <View key={i.key} style={styles.cell}>
          <Card onPress={i.onPress} accessibilityLabel={i.label}>
            <Text variant="title">{formatNumber(i.value)}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={2}>{i.label}</Text>
          </Card>
        </View>
      ))}
    </View>
  );
}
