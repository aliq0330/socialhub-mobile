import { delay, hoursFromNow } from '@/shared/utils';

import type { SocialEvent } from '../types';

export interface EventsService {
  listUpcoming(): Promise<SocialEvent[]>;
}

const MOCK_EVENTS: SocialEvent[] = [
  {
    id: 'evt-trivia-friday',
    title: 'Friday trivia showdown',
    category: 'Game night',
    startsAt: hoursFromNow(3),
    hostName: 'Tom Okafor',
    attendeeCount: 86,
    capacity: 120,
    isOnline: true,
    accent: 3,
  },
  {
    id: 'evt-acoustic-session',
    title: 'Acoustic open mic',
    category: 'Music',
    startsAt: hoursFromNow(20),
    hostName: 'Maya Chen',
    attendeeCount: 42,
    capacity: 60,
    isOnline: true,
    accent: 0,
  },
  {
    id: 'evt-indie-playtest',
    title: 'Indie playtest weekend',
    category: 'Workshop',
    startsAt: hoursFromNow(52),
    hostName: 'Diego Alvarez',
    attendeeCount: 31,
    capacity: null,
    isOnline: true,
    accent: 1,
  },
  {
    id: 'evt-city-meetup',
    title: 'Lisbon community meetup',
    category: 'Meetup',
    startsAt: hoursFromNow(78),
    hostName: 'Sofia Rossi',
    attendeeCount: 57,
    capacity: 80,
    isOnline: false,
    accent: 2,
  },
  {
    id: 'evt-bracket-cup',
    title: 'Weekly bracket cup',
    category: 'Tournament',
    startsAt: hoursFromNow(100),
    hostName: 'Kai Tanaka',
    attendeeCount: 112,
    capacity: 128,
    isOnline: true,
    accent: 4,
  },
];

export const mockEventsService: EventsService = {
  listUpcoming: () =>
    delay([...MOCK_EVENTS].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())),
};

export const eventsService: EventsService = mockEventsService;
