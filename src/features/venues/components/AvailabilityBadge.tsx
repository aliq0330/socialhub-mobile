import { Badge, type BadgeTone } from '@/shared/components';

import type { VenueAvailabilityStatus } from '../engine';

const LABELS: Record<VenueAvailabilityStatus, { label: string; tone: BadgeTone }> = {
  available: { label: 'Available', tone: 'primary' },
  busy: { label: 'Busy', tone: 'warning' },
  full: { label: 'Rooms full', tone: 'danger' },
  unavailable: { label: 'Unavailable', tone: 'neutral' },
};

export function AvailabilityBadge({ status }: { status: VenueAvailabilityStatus }) {
  const { label, tone } = LABELS[status];
  return <Badge label={label} tone={tone} />;
}
