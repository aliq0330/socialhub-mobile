import type { Conn, Identity, RoomManager } from '../../../src/features/games/games/okey/room/manager.ts';
import { PROTOCOL_VERSION, parseClientMsg } from '../../../src/features/games/games/okey/room/protocol.ts';
import type { ServerMsg } from '../../../src/features/games/games/okey/room/protocol.ts';

/** What a connection does before and after its login is checked; the same for the Node server and the one on Cloudflare (`server/games/`). */
export interface Socket { readonly open: boolean; send(text: string): void; close(code: number, reason: string): void }
export interface Login { url: string; anon: string; /** Tests only: a name instead of a login. Never on production. */ guests: boolean }

/** Checks a Supabase login and reads the name and picture of its account. */
export async function verify(login: Login, token: string): Promise<Identity | null> {
  if (!login.url || !login.anon) return null;
  const headers = { apikey: login.anon, Authorization: `Bearer ${token}` };
  const signal = AbortSignal.timeout(5000);
  try {
    const r = await fetch(`${login.url}/auth/v1/user`, { headers, signal });
    if (!r.ok) return null;
    const u = (await r.json()) as { id?: unknown };
    if (typeof u.id !== 'string') return null;
    let name = 'Player';
    let avatar: string | null = null;
    try {
      const p = await fetch(`${login.url}/rest/v1/profiles?id=eq.${u.id}&select=username,display_name,avatar_url`, { headers, signal });
      const row = p.ok ? ((await p.json()) as { username?: string; display_name?: string | null; avatar_url?: string | null }[])[0] : undefined;
      if (row) { name = (row.display_name || row.username || name).slice(0, 30); avatar = typeof row.avatar_url === 'string' ? row.avatar_url : null; }
    } catch { /* the name stays generic */ }
    return { userId: u.id, name, avatar };
  } catch { return null; }
}

function cleanName(n: string | null): string {
  const s = (n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);
  return s.length >= 2 ? s : 'Guest';
}

let seq = 0;

export function connect(mgr: RoomManager, login: Login, socket: Socket): { message(text: string): void; gone(): void } {
  const conn: Conn = {
    id: `c${++seq}`,
    send: (m: ServerMsg) => { if (socket.open) socket.send(JSON.stringify(m)); },
    close: () => socket.close(1000, 'bye'),
  };
  let ready = false;
  let hello = false;
  let bad = 0;
  return {
    message: (text) => {
      const msg = parseClientMsg(text);
      if (!msg) { if (++bad > 20) socket.close(1008, 'bad messages'); if (ready) conn.send({ t: 'err', code: 'bad_message' }); return; }
      if (ready) { if (msg.t !== 'hello') mgr.receive(conn, msg); return; }
      if (msg.t !== 'hello' || hello) return;
      hello = true;
      if (msg.v !== PROTOCOL_VERSION) { conn.send({ t: 'err', code: 'bad_version' }); socket.close(1008, 'version'); return; }
      void (async () => {
        let id: Identity | null = null;
        if (msg.token) id = await verify(login, msg.token);
        else if (login.guests) id = { userId: `guest-${cleanName(msg.name)}`, name: cleanName(msg.name), avatar: null }; // the name is the identity, so a client can come back
        if (!id) { conn.send({ t: 'err', code: 'auth_required' }); socket.close(1008, 'auth'); return; }
        if (!socket.open) return;
        ready = true;
        mgr.attach(conn, id);
      })();
    },
    gone: () => { if (ready) mgr.detach(conn); ready = false; },
  };
}
