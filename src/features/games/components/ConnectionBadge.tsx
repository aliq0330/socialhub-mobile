import { useT } from '@/core/i18n';
import { Badge } from '@/shared/components';

import type { RealtimeStatus } from '../services';

/** Realtime state of the room topic. Without Realtime the room still works: it is fetched every few seconds. */
export function ConnectionBadge({ status }: { status: RealtimeStatus }) {
  const t = useT();
  switch (status) {
    case 'connected':
      return <Badge label={t('games.lobby.connection.connected')} tone="primary" icon="radio" />;
    case 'reconnecting':
      return <Badge label={t('games.lobby.connection.reconnecting')} tone="warning" icon="sync" />;
    case 'closed':
      return <Badge label={t('games.lobby.connection.closed')} tone="warning" icon="cloud-offline-outline" />;
    default:
      return <Badge label={t('games.lobby.connection.connecting')} icon="ellipsis-horizontal" />;
  }
}
