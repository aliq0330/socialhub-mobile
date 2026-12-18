import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Badge, ListGroup, ListRow } from '@/shared/components';

import { useAccountStatus, useModerationUser, useStaffRole } from '../hooks/useModeration';
import { useModerationLabels } from './labels';

/** Settings, "Safety" group: blocked and muted people, my reports, my account status and appeals, and the admin panel for staff. */
export function SafetySettingsSection() {
  const t = useT();
  const labels = useModerationLabels();
  const { live } = useModerationUser();
  const status = useAccountStatus();
  const role = useStaffRole();
  if (!live) return null;
  const active = status.data?.restrictions.filter((r) => r.active).length ?? 0;
  return (
    <ListGroup title={t('moderation.settings.title')}>
      <ListRow icon="ban-outline" title={t('moderation.settings.blocked')} subtitle={t('moderation.settings.blockedHint')} onPress={() => router.push(ROUTES.friendsBlocked)} />
      <ListRow icon="notifications-off-outline" title={t('moderation.settings.muted')} subtitle={t('moderation.settings.mutedHint')} onPress={() => router.push(ROUTES.safetyMuted)} />
      <ListRow icon="flag-outline" title={t('moderation.settings.myReports')} subtitle={t('moderation.settings.myReportsHint')} onPress={() => router.push(ROUTES.safetyReports)} />
      <ListRow
        icon="shield-checkmark-outline"
        title={t('moderation.settings.accountStatus')}
        subtitle={t('moderation.settings.accountStatusHint')}
        trailing={active > 0 ? <Badge label={t('moderation.settings.activeCount', { count: active })} tone="warning" /> : undefined}
        onPress={() => router.push(ROUTES.safetyStatus)}
      />
      {role.data ? (
        <ListRow icon="construct-outline" title={t('moderation.settings.adminPanel')} value={labels.role(role.data)} onPress={() => router.push(ROUTES.admin)} />
      ) : null}
    </ListGroup>
  );
}
