import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { EventsStat } from './components/EventsStat';
import { UpcomingEventsSection } from './components/UpcomingEventsSection';
import { manifest } from './manifest';
import { EventDetailScreen as EventDetailScreenBase } from './screens/EventDetailScreen';
import { EventFormScreen as EventFormScreenBase } from './screens/EventFormScreen';
import { EventPeopleScreen as EventPeopleScreenBase } from './screens/EventPeopleScreen';
import { EventsScreen as EventsScreenBase } from './screens/EventsScreen';

export const eventsModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'events.upcoming', order: 20, component: UpcomingEventsSection }],
    profileStats: [{ id: 'events.stat', order: 30, component: withSectionGate(manifest.id, EventsStat) }],
  },
};

export const EventsScreen = withModuleGate(manifest.id, EventsScreenBase);
export const EventDetailScreen = withModuleGate(manifest.id, EventDetailScreenBase);
export const EventFormScreen = withModuleGate(manifest.id, EventFormScreenBase);
export const EventPeopleScreen = withModuleGate(manifest.id, EventPeopleScreenBase);
export { useDiscoverEvents, useUpcomingEvents } from './hooks/eventQueries';
export type { EventCategory, EventItem } from './engine/types';
