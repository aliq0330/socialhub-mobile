import { useT } from '@/core/i18n';
import { Avatar, Button, ListItem } from '@/shared/components';

import type { OpenHome } from '../services';

export function OpenHomeRow({ home, busy, onVisit }: { home: OpenHome; busy: boolean; onVisit: (ownerId: string) => void }) {
  const t = useT();
  const note = home.people > 0 ? t('homes.hub.inside', { count: home.people }) : home.friend ? t('homes.hub.friend') : t('homes.hub.everyone');
  return (
    <ListItem
      title={home.name}
      subtitle={`${home.ownerName} · ${note}`}
      leading={<Avatar name={home.ownerName} userId={home.ownerId} uri={home.ownerAvatar} size={44} />}
      trailing={<Button compact variant="secondary" label={t('homes.visit.go')} loading={busy} onPress={() => onVisit(home.ownerId)} />}
      onPress={() => onVisit(home.ownerId)}
    />
  );
}
