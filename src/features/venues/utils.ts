import type { VenueDefinition, VenueEvent } from './engine';
import { translate } from '../../core/i18n/translate.ts';

/** Human-readable line for an event, e.g. "Alex waved". Pure presentation helper. */
export function describeEvent(event: VenueEvent, nameOf: (userId?: string) => string, definition?: VenueDefinition): string {
  const actor = nameOf(event.actorId);
  const target = nameOf(event.targetId);
  const data = event.data ?? {};
  const label = (id: unknown, kind: 'roles' | 'interactions') =>
    String((definition?.[kind] as readonly { id: string; label: string }[] | undefined)?.find((x) => x.id === id)?.label ?? id).toLowerCase();
  switch (event.type) {
    case 'room.created': return translate('venues.utils.openedRoom', { actor });
    case 'room.closed': return translate('venues.describeEvent.roomClosed');
    case 'room.locked': return translate('venues.utils.lockedRoom', { actor });
    case 'room.unlocked': return translate('venues.utils.unlockedRoom', { actor });
    case 'participant.joined': return translate('venues.utils.joined', { actor });
    case 'participant.left': return translate('venues.utils.left', { actor });
    case 'participant.kicked': return translate('venues.utils.removed', { actor, target });
    case 'participant.banned': return translate('venues.utils.banned', { actor, target });
    case 'participant.unbanned': return translate('venues.utils.unbanned', { actor, target });
    case 'participant.muted': return translate('venues.utils.muted', { actor, target });
    case 'participant.unmuted': return translate('venues.utils.unmuted', { actor, target });
    case 'participant.role-changed': return translate('venues.utils.now', { target, value: label(data.to, 'roles') });
    case 'participant.zone-changed': return translate('venues.utils.moved', { actor });
    case 'host.changed': return translate('venues.utils.newHost', { target });
    case 'phase.changed': {
      const phase = definition?.phases?.phases.find((p) => p.id === data.to)?.label ?? String(data.to);
      return `Now: ${phase}`;
    }
    case 'interaction': return `${actor} ${label(data.interaction, 'interactions')}${event.targetId ? ` → ${target}` : ''}`;
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  get ceremony() { return translate('venues.utils.ceremony'); },
  get civic() { return translate('venues.utils.civic'); },
  get entertainment() { return translate('venues.utils.entertainment'); },
  get dining() { return translate('venues.utils.dining'); },
  get social() { return translate('venues.utils.social'); },
  get outdoor() { return translate('venues.utils.outdoor'); },
  get sports() { return translate('venues.utils.sports'); },
  get custom() { return translate('venues.utils.custom'); },
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}
