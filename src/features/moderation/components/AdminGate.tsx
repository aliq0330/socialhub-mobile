import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { EmptyState, ErrorState, LoadingState, Screen, Text } from '@/shared/components';

import { staffRank } from '../domain/policy';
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
  if (!role.data || staffRank(role.data) < staffRank(min)) {
    return <Screen><EmptyState icon="lock-closed-outline" title={t('moderation.admin.noAccessTitle')} description={t('moderation.admin.noAccessBody')} /></Screen>;
  }
  return <>{children(role.data)}</>;
}

/** Number + label tiles, two to a row (the panel's start, the economy overview). */
export function StatGrid({ items }: { items: ReadonlyArray<{ key: string; label: string; value: number; onPress?: () => void }> }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((i) => (
        <Pressable
          key={i.key}
          accessibilityRole={i.onPress ? 'button' : 'text'}
          accessibilityLabel={`${formatNumber(i.value)} ${i.label}`}
          onPress={i.onPress}
          disabled={!i.onPress}
          style={{ flexGrow: 1, flexBasis: '45%', padding: 14, borderRadius: 22, backgroundColor: colors.surface }}
        >
          <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 28, lineHeight: 34, letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{formatNumber(i.value)}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2} style={{ fontSize: 11, lineHeight: 15 }}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
