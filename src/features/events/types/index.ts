export type EventCategory = 'Game night' | 'Music' | 'Meetup' | 'Workshop' | 'Tournament';

export interface SocialEvent {
  id: string;
  title: string;
  category: EventCategory;
  /** ISO 8601 timestamp. */
  startsAt: string;
  hostName: string;
  attendeeCount: number;
  capacity: number | null;
  isOnline: boolean;
  accent: number;
}
