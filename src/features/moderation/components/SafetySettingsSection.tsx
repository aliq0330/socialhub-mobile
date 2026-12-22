import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { ListGroup, ListRow } from '@/shared/components';

import { useStaffRole } from '../hooks/useModeration';

/** Settings, the safety row of the link list. */
export function SafetySettingsRow() {
  const t = useT();
  return <ListRow icon="shield" title={t('moderation.settings.title')} subtitle={t('moderation.settings.hint')} onPress={() => router.push(ROUTES.safety)} />;
}

/** Settings, the admin panel: only for staff (every staff call is checked again by the database). */
export function AdminPanelRow() {
  const t = useT();
  const role = useStaffRole();
  if (!role.data) return null;
  return (
    <ListGroup>
      <ListRow icon="chart" title={t('moderation.settings.adminPanel')} subtitle={t('moderation.settings.adminHint')} onPress={() => router.push(ROUTES.admin)} />
    </ListGroup>
  );
}
