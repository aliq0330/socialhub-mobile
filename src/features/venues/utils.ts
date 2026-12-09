import type { VenueDefinition, VenueEvent } from './engine';

/** Human-readable line for an event, e.g. "Alex waved". Pure presentation helper. */
export function describeEvent(event: VenueEvent, nameOf: (userId?: string) => string, definition?: VenueDefinition): string {
  const actor = nameOf(event.actorId);
  const target = nameOf(event.targetId);
  const data = event.data ?? {};
  const label = (id: unknown, kind: 'roles' | 'interactions') =>
    String((definition?.[kind] as readonly { id: string; label: string }[] | undefined)?.find((x) => x.id === id)?.label ?? id).toLowerCase();
  switch (event.type) {
    case 'room.created': return `${actor} opened the room`;
    case 'room.closed': return 'The room closed';
    case 'room.locked': return `${actor} locked the room`;
    case 'room.unlocked': return `${actor} unlocked the room`;
    case 'participant.joined': return `${actor} joined`;
    case 'participant.left': return `${actor} left`;
    case 'participant.kicked': return `${actor} removed ${target}`;
    case 'participant.banned': return `${actor} banned ${target}`;
    case 'participant.unbanned': return `${actor} unbanned ${target}`;
    case 'participant.muted': return `${actor} muted ${target}`;
    case 'participant.unmuted': return `${actor} unmuted ${target}`;
    case 'participant.role-changed': return `${target} is now ${label(data.to, 'roles')}`;
    case 'participant.zone-changed': return `${actor} moved`;
    case 'host.changed': return `${target} is the new host`;
    case 'phase.changed': {
      const phase = definition?.phases?.phases.find((p) => p.id === data.to)?.label ?? String(data.to);
      return `Now: ${phase}`;
    }
    case 'interaction': return `${actor} ${label(data.interaction, 'interactions')}${event.targetId ? ` → ${target}` : ''}`;
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  ceremony: 'Ceremony',
  civic: 'Civic',
  entertainment: 'Entertainment',
  dining: 'Dining',
  social: 'Social',
  outdoor: 'Outdoor',
  sports: 'Sports',
  custom: 'Custom',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}
