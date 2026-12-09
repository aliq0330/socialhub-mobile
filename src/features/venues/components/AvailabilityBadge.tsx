import { translate } from '@/core/i18n';
import { Badge, type BadgeTone } from '@/shared/components';

import type { VenueAvailabilityStatus } from '../engine';

const LABELS: Record<VenueAvailabilityStatus, { label: string; tone: BadgeTone }> = {
  available: { get label() { return translate('venues.availabilityBadge.available'); }, tone: 'primary' },
  busy: { get label() { return translate('venues.availabilityBadge.busy'); }, tone: 'warning' },
  full: { get label() { return translate('venues.availabilityBadge.roomsFull'); }, tone: 'danger' },
  unavailable: { get label() { return translate('common.shared.unavailable'); }, tone: 'neutral' },
};

export function AvailabilityBadge({ status }: { status: VenueAvailabilityStatus }) {
  const { label, tone } = LABELS[status];
  return <Badge label={label} tone={tone} />;
}
