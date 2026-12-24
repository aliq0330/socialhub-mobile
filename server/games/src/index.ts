import { supabaseAdmit } from '../../nightfall/src/arena.ts';
import { isUuid, tokenFromProtocols } from '../../../src/core/relay/wire.ts';

import type { Env } from './env.ts';
import { nightfallDoor } from './nightfall.ts';

export { Arena } from './arena.ts';
export { NightfallLobby, NightfallMatch } from './nightfall.ts';
export { Okey } from './okey.ts';

/**
 * The real-time games on Cloudflare (docs/GAMES-SERVER.md). The rules are the shared engines in `src/features`; the hubs are the ones of the Node
 * servers (`server/nightfall`, `server/okey`). This Worker only decides which object a phone talks to:
 *
 *   /arena?room=<uuid>                  one object per game room, after Supabase let the player in
 *   /arena/result?room=<uuid>&session=  how a match ended, for the referee
 *   /ws, /ws?room=<CODE>                NIGHTFALL: the door, a room
 *   /okey, /okey/status                 all Okey tables
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response(`ok ${env.BUILD ?? 'dev'}`, { headers: { 'Access-Control-Allow-Origin': '*' } });
    const room = url.searchParams.get('room');
    if (url.pathname === '/arena/result') {
      const session = url.searchParams.get('session') ?? '';
      if (!room || !isUuid(room) || session.length > 64) return new Response('not found', { status: 404 });
      return env.ARENA.get(env.ARENA.idFromName(room)).fetch(`https://arena/result?session=${encodeURIComponent(session)}`);
    }
    const okey = () => env.OKEY.get(env.OKEY.idFromName('tables'));
    if (url.pathname === '/okey/status') return okey().fetch('https://okey/status');
    if (url.pathname !== '/ws' && url.pathname !== '/arena' && url.pathname !== '/okey') return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (!(await env.DOOR.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success) return new Response('too many', { status: 429 });
    if (url.pathname === '/ws') return nightfallDoor(request, env, room);
    if (url.pathname === '/okey') return okey().fetch('https://okey/join', { headers: { Upgrade: 'websocket' } });

    const token = tokenFromProtocols(request.headers.get('Sec-WebSocket-Protocol'));
    if (!token || !room || !isUuid(room)) return new Response('unauthorized', { status: 401 });
    const ticket = await supabaseAdmit(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, (input, init) => fetch(input, init))(token, room).catch(() => null);
    if (!ticket) return new Response('forbidden', { status: 403 });
    return env.ARENA.get(env.ARENA.idFromName(room)).fetch('https://arena/join', { headers: { Upgrade: 'websocket', 'x-token': token, 'x-ticket': encodeURIComponent(JSON.stringify(ticket)) } });
  },
};
