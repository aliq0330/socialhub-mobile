import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { Badge, ListRow, Toggle } from '@/shared/components';

import { useBugList, useBugUser } from '../hooks/useBugs';
import { useBugButton } from '../store';

/** Settings: the person's own switch for the button. */
export function BugButtonRow() {
  const t = useT();
  const { live } = useBugUser();
  const shown = useBugButton((s) => s.shown);
  if (!live) return null;
  return (
    <ListRow icon="bug-outline" title={t('bugs.settings.title')} subtitle={t('bugs.settings.hint')}
      trailing={<Toggle value={shown} onValueChange={(on) => useBugButton.setState({ shown: on })} accessibilityLabel={t('bugs.settings.title')} />} />
  );
}

/** Staff panel: the way to the reports, with the number of new ones. */
export function BugStaffRow() {
  const t = useT();
  const waiting = useBugList('new').data?.pages[0]?.counts.new ?? 0;
  return (
    <ListRow icon="bug-outline" title={t('bugs.staff.title')} subtitle={t('bugs.staff.hint')} trailing={waiting > 0 ? <Badge label={formatNumber(waiting)} tone="primary" /> : undefined}
      onPress={() => router.push(ROUTES.adminBugs)} />
  );
}
