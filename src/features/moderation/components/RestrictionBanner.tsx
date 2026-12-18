import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, useT } from '@/core/i18n';
import { Button, Card, Icon, Text } from '@/shared/components';

import { useAccountStatus } from '../hooks/useModeration';
import { useModerationLabels } from './labels';

/**
 * Tells the signed-in person, on Home and in Settings, that their account is suspended or limited, until when, and where to appeal.
 * Renders nothing for everyone else (and nothing while loading or offline: the server enforces the restriction either way).
 */
export function RestrictionBanner() {
  const t = useT();
  const labels = useModerationLabels();
  const status = useAccountStatus();
  const active = status.data?.restrictions.filter((r) => r.active) ?? [];
  if (active.length === 0) return null;
  const suspension = active.find((r) => r.kind === 'suspended');
  const first = suspension ?? active[0];
  if (!first) return null;
  const until = first.endsAt ? t('moderation.banner.until', { date: formatDateTime(first.endsAt) }) : t('moderation.banner.permanent');
  return (
    <Card>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="shield-outline" tone="warning" />
          <Text variant="subheading" style={{ flex: 1 }}>{suspension ? t('moderation.banner.suspendedTitle') : t('moderation.banner.restrictedTitle')}</Text>
        </View>
        <Text variant="body" tone="secondary">
          {suspension
            ? t('moderation.banner.suspendedBody', { until })
            : t('moderation.banner.restrictedBody', { what: active.map((r) => labels.restriction(r.kind)).join(', '), until })}
        </Text>
        <Button label={t('moderation.banner.details')} variant="secondary" compact onPress={() => router.push(ROUTES.safetyStatus)} />
      </View>
    </Card>
  );
}
