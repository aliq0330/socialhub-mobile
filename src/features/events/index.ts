import { withModuleGate, type FeatureModule } from '@/core/modules';

import { UpcomingEventsSection } from './components/UpcomingEventsSection';
import { manifest } from './manifest';
import { EventsScreen as EventsScreenBase } from './screens/EventsScreen';

export const eventsModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'events.upcoming', order: 20, component: UpcomingEventsSection }],
  },
};

export const EventsScreen = withModuleGate(manifest.id, EventsScreenBase);
export { useUpcomingEvents } from './hooks/useEvents';
export type { EventCategory, SocialEvent } from './types';
