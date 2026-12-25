/**
 * The server of the real-time games (`server/games/`, docs/GAMES-SERVER.md): arena, NIGHTFALL and Okey on Cloudflare. The address is public.
 * The way back: `EXPO_PUBLIC_GAMES_URL=wss://nightfall-server-73fm.onrender.com` (the old server answers the same paths for arena and NIGHTFALL).
 * Pure: also read by the tests and tools.
 */
export const GAMES_URL = (process.env.EXPO_PUBLIC_GAMES_URL?.trim() || 'wss://socialhub-games.aliq0330.workers.dev').replace(/\/+$/, '');

/** The voice server (`server/voice/`, docs/VOICE.md). Public, like the one above. */
export const VOICE_URL = (process.env.EXPO_PUBLIC_VOICE_URL?.trim() || 'wss://socialhub-voice.aliq0330.workers.dev').replace(/\/+$/, '');
