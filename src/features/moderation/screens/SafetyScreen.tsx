import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useBlockedUsers } from '@/features/friends';
import { ListGroup, ListRow, Notice, Screen } from '@/shared/components';

import { useAccountStatus, useMutedPeople, useMyReports } from '../hooks/useModeration';

/** Safety: how my account stands, and the doors to blocked and muted people, my reports and appeals. */
export function SafetyScreen() {
  const t = useT();
  const status = useAccountStatus();
  const blocked = useBlockedUsers();
  const muted = useMutedPeople();
  const reports = useMyReports();
  const restricted = (status.data?.restrictions.some((r) => r.active) ?? false) || (status.data?.suspended ?? false);
  const open = reports.data?.pages.flat().filter((r) => r.status === 'pending' || r.status === 'under_review' || r.status === 'escalated').length;
  const people = (n: number | undefined) => (n === undefined ? undefined : t('moderation.settings.people', { n: formatNumber(n) }));

  return (
    <Screen gap={12}>
      {status.data ? (
        <Notice tone={restricted ? 'warning' : 'success'} message={restricted ? t('moderation.settings.restricted') : t('moderation.settings.fine')} />
      ) : null}
      <ListGroup>
        <ListRow icon="lock" title={t('moderation.settings.blocked')} subtitle={people(blocked.data?.length)} onPress={() => router.push(ROUTES.friendsBlocked)} />
        <ListRow icon="bell" title={t('moderation.settings.muted')} subtitle={people(muted.data?.length)} onPress={() => router.push(ROUTES.safetyMuted)} />
        <ListRow icon="flag" title={t('moderation.settings.myReports')} subtitle={open === undefined ? undefined : t('moderation.settings.underReview', { n: formatNumber(open) })} onPress={() => router.push(ROUTES.safetyReports)} />
        <ListRow icon="shield" title={t('moderation.settings.accountStatus')} subtitle={t('moderation.settings.accountStatusHint')} onPress={() => router.push(ROUTES.safetyStatus)} />
      </ListGroup>
    </Screen>
  );
}
