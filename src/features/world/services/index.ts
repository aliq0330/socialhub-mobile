import { isSupabaseConfigured, movementProviderRequest, roomsUrl } from '@/core/config';
import { createLive } from '@/core/relay/openLive';
import { supabase } from '@/services/supabase/client';

import { MOCK_PLAYER, MockRoomService } from '../engine/mock.ts';
import type { WorldRoomService, WorldTransport } from '../engine/ports.ts';
import { createBuiltInLayoutRegistry } from '../engine/registry.ts';

import { CloudflareRelayTransport } from './cloudflare/relayTransport.ts';
import { DemoAdminService, DemoChatService, DemoEventsService, DemoExtrasService, DemoWorld } from './mock/demoWorld';
import { postgresChanges, RoomAvatarCache, SupabaseChatService, SupabaseEventsService, SupabaseRealtimeTransport, SupabaseRoomService } from './supabase';
import { selectMovementProvider } from './transportProvider.ts';
import type { RoomAdminService, RoomChatService, RoomExtrasService, RoomSeatsService, WorldEventsService } from './types';

export type WorldMode = 'live' | 'demo';

export interface WorldServices {
  /** `live` = real Supabase backend and Realtime. `demo` = in-app simulation with scripted bots (MOCK). */
  mode: WorldMode;
  rooms: WorldRoomService;
  admin: RoomAdminService;
  extras: RoomExtrasService;
  /** Talking seats and spectators; the demo has none. */
  seats: RoomSeatsService | null;
  chat: RoomChatService;
  events: WorldEventsService;
  /** Loads avatars of the people in a room (live mode only). */
  avatars: RoomAvatarCache | null;
  createTransport(): WorldTransport;
  /** Demo only: makes the room feel populated. */
  demo: DemoWorld | null;
}

let cached: { key: string; services: WorldServices } | null = null;

/** The realtime transport of a live room, chosen by `EXPO_PUBLIC_MOVEMENT_PROVIDER` (`cloudflare` by default). */
function createLiveTransport(client: NonNullable<typeof supabase>): WorldTransport {
  const choice = selectMovementProvider(movementProviderRequest);
  if (choice.fellBack) console.warn(`[SocialHub] Movement provider "${choice.requested}" is not available; using ${choice.id}.`);
  const getAccessToken = async () => (await client.auth.getSession()).data.session?.access_token ?? null;
  switch (choice.id) {
    case 'cloudflare':
      return new CloudflareRelayTransport({ url: roomsUrl, getAccessToken });
    case 'supabase':
      return new SupabaseRealtimeTransport(client, { getAccessToken });
  }
}
let demoWorld: DemoWorld | null = null;

/** Real backend needs a configured Supabase client AND a real signed-in account (demo accounts are not real users). */
export function canUseLiveWorld(signedInWithAccount: boolean): boolean {
  return !!supabase && isSupabaseConfigured && signedInWithAccount;
}

/**
 * The one place that chooses real vs mock. Real and mock never mix: a `live` bundle only holds Supabase
 * services; a `demo` bundle only holds in-memory ones.
 */
export function getWorldServices(mode: WorldMode, userId: string): WorldServices {
  const key = `${mode}:${userId}`;
  if (cached?.key === key) return cached.services;
  let services: WorldServices;
  if (mode === 'live' && supabase) {
    const client = supabase;
    const rooms = new SupabaseRoomService(client);
    services = {
      mode,
      rooms,
      admin: rooms,
      extras: rooms,
      seats: rooms,
      chat: new SupabaseChatService(client, createLive(client, postgresChanges(client))),
      events: new SupabaseEventsService(client),
      avatars: new RoomAvatarCache(client),
      createTransport: () => createLiveTransport(client),
      demo: null,
    };
  } else {
    demoWorld ??= new DemoWorld(createBuiltInLayoutRegistry());
    const world = demoWorld;
    services = {
      mode: 'demo',
      rooms: new MockRoomService(world.backend, MOCK_PLAYER(userId)),
      admin: new DemoAdminService(world),
      extras: new DemoExtrasService(world),
      seats: null,
      chat: new DemoChatService(world, userId),
      events: new DemoEventsService(world, userId),
      avatars: null,
      createTransport: () => world.hub.transport(),
      demo: world,
    };
  }
  cached = { key, services };
  return services;
}

export function resetWorldServices(): void {
  cached = null;
  demoWorld?.stop();
  demoWorld = null;
}
