import { fail } from '../../../shared/utils/result.ts';
import { notConfigured } from './errors.ts';
import type { EventsService } from './eventsService.ts';

const no = () => {
  const e = notConfigured();
  return Promise.resolve(fail<never>(e.code, e.message));
};

/** Used when no backend is configured. It never invents events: every call answers `not_configured`. */
export const unavailableEventsService: EventsService = {
  source: 'unavailable',
  discover: no, get: no, create: no, update: no, join: no, leave: no, respondToInvitation: no, respondToRequest: no, invite: no,
  cancelInvitation: no, remove: no, setRole: no, setStatus: no, start: no, enter: no, people: no, peopleMeta: no, invitedCount: no, friendsToInvite: no, reminder: no, setReminder: no, uploadCover: no,
};
