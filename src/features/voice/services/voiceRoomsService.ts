import { translate } from '@/core/i18n';
import { delay } from '@/shared/utils/delay';

import type { VoiceRoom } from '../types';

/** Data-access contract. A Supabase-backed implementation can replace the mock later. */
export interface VoiceRoomsService {
  listActive(): Promise<VoiceRoom[]>;
  getById(id: string): Promise<VoiceRoom | null>;
}

// Sample rooms: live voice needs a development build (docs/PHASE-*), so this list only previews the screens. Titles are
// getters so they follow the language of the app.
const MOCK_ROOMS: VoiceRoom[] = [
  {
    id: 'room-night-chat',
    get title() {
      return translate('voice.samples.nightTitle');
    },
    get topic() {
      return translate('voice.samples.nightTopic');
    },
    hostName: 'Elif',
    speakerNames: ['Elif', 'Mert', 'Zeynep', 'Can', 'Ada'],
    listenerCount: 5,
    isLive: true,
    language: 'tr',
    tags: [],
    accent: 0,
  },
  {
    id: 'room-music-picks',
    get title() {
      return translate('voice.samples.musicTitle');
    },
    get topic() {
      return translate('voice.samples.musicTopic');
    },
    hostName: 'Zeynep',
    speakerNames: ['Zeynep', 'Can', 'Ada'],
    listenerCount: 3,
    isLive: true,
    language: 'tr',
    tags: [],
    accent: 2,
  },
  {
    id: 'room-play-together',
    get title() {
      return translate('voice.samples.gamesTitle');
    },
    get topic() {
      return translate('voice.samples.gamesTopic');
    },
    hostName: 'Mert',
    speakerNames: ['Mert', 'Deniz'],
    listenerCount: 2,
    isLive: true,
    language: 'tr',
    tags: [],
    accent: 3,
  },
];

export const mockVoiceRoomsService: VoiceRoomsService = {
  listActive: () => delay([...MOCK_ROOMS]),
  getById: (id) => delay(MOCK_ROOMS.find((room) => room.id === id) ?? null, 300),
};

export const voiceRoomsService: VoiceRoomsService = mockVoiceRoomsService;
