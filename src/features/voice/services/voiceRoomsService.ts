import { delay } from '@/shared/utils/delay';

import type { VoiceRoom } from '../types';

/** Data-access contract. A Supabase-backed implementation can replace the mock later. */
export interface VoiceRoomsService {
  listActive(): Promise<VoiceRoom[]>;
  getById(id: string): Promise<VoiceRoom | null>;
}

const MOCK_ROOMS: VoiceRoom[] = [
  {
    id: 'room-lofi-late-night',
    title: 'Late-night lo-fi & chill',
    topic: 'Unwind with music picks and easy conversation.',
    hostName: 'Maya Chen',
    speakerNames: ['Maya Chen', 'Jonas Weber', 'Priya Nair'],
    listenerCount: 128,
    isLive: true,
    language: 'English',
    tags: ['Music', 'Chill'],
    accent: 0,
  },
  {
    id: 'room-indie-devlog',
    title: 'Indie dev logs: ship it Friday',
    topic: 'Share what you are building this week and get feedback.',
    hostName: 'Diego Alvarez',
    speakerNames: ['Diego Alvarez', 'Sofia Rossi'],
    listenerCount: 64,
    isLive: true,
    language: 'English',
    tags: ['Dev', 'Indie'],
    accent: 1,
  },
  {
    id: 'room-trivia-battle',
    title: 'Trivia battle: 90s edition',
    topic: 'Teams, buzzers and questionable music knowledge.',
    hostName: 'Tom Okafor',
    speakerNames: ['Tom Okafor', 'Lena Fischer', 'Kai Tanaka', 'Amara Bello'],
    listenerCount: 212,
    isLive: true,
    language: 'English',
    tags: ['Games', 'Trivia'],
    accent: 3,
  },
  {
    id: 'room-language-exchange',
    title: 'Language exchange: Spanish / English',
    topic: 'Practice speaking in a friendly, low-pressure space.',
    hostName: 'Lucía Fernández',
    speakerNames: ['Lucía Fernández', 'Ben Carter'],
    listenerCount: 41,
    isLive: true,
    language: 'Español / English',
    tags: ['Learning'],
    accent: 2,
  },
];

export const mockVoiceRoomsService: VoiceRoomsService = {
  listActive: () => delay([...MOCK_ROOMS]),
  getById: (id) => delay(MOCK_ROOMS.find((room) => room.id === id) ?? null, 300),
};

export const voiceRoomsService: VoiceRoomsService = mockVoiceRoomsService;
