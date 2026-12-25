import { supabaseAdmit } from '../../nightfall/src/arena.ts';
import { isTableName } from '../../../src/features/games/table/wire.ts';
import { isUuid, tokenFromProtocols } from '../../../src/core/relay/wire.ts';

import type { Env } from './env.ts';
import { nightfallDoor, nightfallMatch } from './nightfall.ts';
import { raceDoor } from './races.ts';
import { userOf } from './supabase.ts';
import { firstTable, sameSecret } from './tables.ts';

export { Arena } from './arena.ts';
export { NightfallLobby, NightfallMatch } from './nightfall.ts';
export { Okey } from './okey.ts';
export { Races } from './races.ts';
export { Tables } from './tables.ts';

/**
 * The real-time games on Cloudflare (docs/GAMES-SERVER.md). The rules are the shared engines in `src/features`; the hubs are the ones of the Node
 * servers (`server/nightfall`, `server/okey`). This Worker only decides which object a phone talks to:
 *
 *   /arena?room=<uuid>                  one object per game room (NIGHTFALL: per match), after Supabase let the player in
 *   /arena/result?room=<uuid>&session=  how a match ended, for the referee
 *   /ws, /ws?room=<CODE>                NIGHTFALL: the door, a room
 *   /okey, /okey/status                 all Okey tables
 *   /table?room=<uuid>[&at=t0]          the tables of the card games, many in one object (docs/TABLE-SERVER.md)
 *   /race?game=racing|subway            the tape of a finished race: replayed, its result written (POST)
 *   /table/back?session=&at=            the referee function takes a match back (POST, with the shared secret)
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response(`ok ${env.BUILD ?? 'dev'}`, { headers: { 'Access-Control-Allow-Origin': '*' } });
    const room = url.searchParams.get('room');
    if (url.pathname === '/race') return raceDoor(request, env, url.searchParams.get('game'));
    if (url.pathname === '/arena/result') {
      const session = url.searchParams.get('session') ?? '';
      if (!room || !isUuid(room) || session.length > 64) return new Response('not found', { status: 404 });
      if (url.searchParams.get('game') === 'nightfall') return nightfallMatch(env, session).fetch('https://room/result');
      return env.ARENA.get(env.ARENA.idFromName(room)).fetch(`https://arena/result?session=${encodeURIComponent(session)}`);
    }
    const okey = () => env.OKEY.get(env.OKEY.idFromName('tables'));
    if (url.pathname === '/okey/status') return okey().fetch('https://okey/status');
    const named = url.searchParams.get('at');
    const table = (at: string) => env.TABLES.get(env.TABLES.idFromName(at));
    if (url.pathname === '/table/status') return table(isTableName(named) ? named : 't0').fetch('https://table/status');
    if (url.pathname === '/table/back') {
      const session = url.searchParams.get('session') ?? '';
      if (request.method !== 'POST' || !isTableName(named) || !isUuid(session)) return new Response('not found', { status: 404 });
      if (!(await sameSecret(request.headers.get('x-okey-secret') ?? '', env.OKEY_BANK_SECRET ?? ''))) return new Response('unauthorized', { status: 401 });
      return table(named).fetch(`https://table/back?session=${session}`, { method: 'POST' });
    }
    if (url.pathname !== '/table' && url.pathname !== '/ws' && url.pathname !== '/arena' && url.pathname !== '/okey') return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (!(await env.DOOR.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success) return new Response('too many', { status: 429 });
    if (url.pathname === '/ws') return nightfallDoor(request, env, room);
    if (url.pathname === '/okey') return okey().fetch('https://okey/join', { headers: { Upgrade: 'websocket' } });

    const token = tokenFromProtocols(request.headers.get('Sec-WebSocket-Protocol'));
    if (!token || !room || !isUuid(room)) return new Response('unauthorized', { status: 401 });
    if (url.pathname === '/table') {
      const user = await userOf(env, token).catch(() => null);
      if (!user) return new Response('forbidden', { status: 403 });
      const at = isTableName(named) ? named : firstTable(room, env);
      return table(at).fetch('https://table/join', { headers: { Upgrade: 'websocket', 'x-user': user, 'x-room': room, 'x-at': at } });
    }
    const ticket = await supabaseAdmit(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, (input, init) => fetch(input, init))(token, room).catch(() => null);
    if (!ticket) return new Response('forbidden', { status: 403 });
    if (ticket.game === 'nightfall') return nightfallMatch(env, ticket.session).fetch('https://room/session', { headers: { Upgrade: 'websocket', 'x-room': room, 'x-ticket': encodeURIComponent(JSON.stringify(ticket)) } });
    return env.ARENA.get(env.ARENA.idFromName(room)).fetch('https://arena/join', { headers: { Upgrade: 'websocket', 'x-token': token, 'x-room': room, 'x-ticket': encodeURIComponent(JSON.stringify(ticket)) } });
  },
};
