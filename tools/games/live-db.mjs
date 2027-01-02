/** A pretend Supabase on this machine for the live tools: the login says who it is, everything else is a real Postgres with every migration. */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

import { Session, errCode, lit } from '../../supabase/verification/psql.mjs';

export const token = (u) => `aaaa.${Buffer.from(JSON.stringify({ sub: u })).toString('base64url')}.${'x'.repeat(20)}`;
export const userOf = (auth) => { try { return JSON.parse(Buffer.from((auth ?? '').split('.')[1], 'base64url').toString()).sub; } catch { return undefined; } };
/** The arguments as PostgREST hands them over: each in the type the function asks for. */
const list = (args, types) => Object.entries(args).map(([k, v]) => {
  const type = types[k];
  if (v === null) return `${k} => null`;
  // a string is JSON already written out (the verification scripts)
  if ((type === 'jsonb' || type === 'json') && typeof v !== 'string') return `${k} => ${lit(JSON.stringify(v))}::${type}`;
  if (Array.isArray(v)) return `${k} => array[${v.map((x) => lit(x)).join(',')}]::${type ?? 'uuid[]'}`;
  return `${k} => ${typeof v === 'object' ? `${lit(JSON.stringify(v))}::jsonb` : lit(v)}`;
}).join(', ');
const rows = (out) => { try { return JSON.parse(out || 'null'); } catch { return out === 't' ? true : out === 'f' ? false : out; } };

/** `functions`: handlers for `/functions/v1/<name>`. */
export async function liveDb(database, port, functions = {}) {
  const pool = Array.from({ length: 4 }, () => new Session(['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', database]));
  let turn = 0;
  const db = () => pool[(turn += 1) % pool.length];
  const admin = async (sql) => { const { out, err } = await db().sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
  /** What a function answers with: PostgREST sends the rows of a table as a list, one row as an object. */
  const tables = new Map();
  const tableOf = async (fn) => {
    if (!tables.has(fn)) tables.set(fn, /^[a-z_0-9]+$/.test(fn) ? await admin(`select coalesce(max(case when p.proretset and (t.typtype = 'c' or p.prorettype = 'record'::regtype) then 'list' when t.typtype = 'c' then 'row' end), '') from pg_proc p join pg_type t on t.oid = p.prorettype where p.pronamespace = 'public'::regnamespace and p.proname = '${fn}';`) : '');
    return tables.get(fn);
  };
  const argTypes = new Map();
  const typesOf = async (fn) => {
    if (!argTypes.has(fn)) argTypes.set(fn, /^[a-z_0-9]+$/.test(fn) ? JSON.parse((await admin(`select coalesce(jsonb_object_agg(a.n, format_type(a.t, null)), '{}') from pg_proc p, unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[]) as a(n, t) where p.pronamespace = 'public'::regnamespace and p.proname = '${fn}' and a.n <> '';`)) || '{}') : {});
    return argTypes.get(fn);
  };
  const call = async (role, uid, fn, args = {}) => {
    const types = await typesOf(fn);
    const shape = (await tableOf(fn)).trim();
    const what = shape === 'row' ? `to_jsonb(public.${fn}(${list(args, types)}))` : shape === 'list' ? `coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.${fn}(${list(args, types)}) x` : `public.${fn}(${list(args, types)})`;
    const { out, err } = await db().sql(`begin; set local role ${role}; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select ${what}; commit;`);
    const code = errCode(err);
    return code ? { error: code } : { value: rows(out) };
  };
  const asked = [];
  /** Just enough of PostgREST for a screen to open: the columns of one table by equality, as that person. */
  const rest = async (uid, req, sent = '') => {
    const u = new URL(req.url, 'http://x');
    const name = u.pathname.split('/').pop();
    if (!/^[a-z_]+$/.test(name)) return Response.json([]);
    const asked = u.searchParams.get('select') ?? '*';
    // `a`, `name:a`, `name:a->>key`
    const columns = /^[a-zA-Z_0-9, :>-]+$/.test(asked) ? asked.split(',').map((c) => c.trim().replace(/^([a-z_0-9]+):([a-z_0-9]+)(?:->>([a-zA-Z_0-9]+))?$/, (_, as, from, key) => `${from}${key ? `->>'${key}'` : ''} as ${as}`)).join(', ') : '*';
    const where = [...u.searchParams].filter(([k, v]) => /^[a-z_]+$/.test(k) && /^(eq\.|in\.\()/.test(v)).map(([k, v]) => (v.startsWith('eq.') ? `x.${k}::text = ${lit(v.slice(3))}` : `x.${k}::text in (${v.slice(4, -1).split(',').map((o) => lit(o.replace(/^"|"$/g, ''))).join(',')})`));
    if (req.method === 'PATCH') {
      const patch = JSON.parse(sent);
      const keys = Object.keys(patch).filter((k) => /^[a-z_0-9]+$/.test(k));
      if (!where.length || !keys.length) return Response.json([]);
      const r = await db().sql(`begin; set local role authenticated; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; with row as (select * from jsonb_populate_record(null::public.${name}, ${lit(JSON.stringify(patch))}::jsonb)), done as (update public.${name} x set ${keys.map((k) => `${k} = (select ${k} from row)`).join(', ')} where ${where.join(' and ')} returning ${columns}) select coalesce(jsonb_agg(done), '[]') from done; commit;`);
      const c = errCode(r.err);
      if (c) return Response.json({ message: c }, { status: 400 });
      const changed = rows(r.out);
      return req.headers.accept?.includes('object') ? (changed[0] ? Response.json(changed[0]) : Response.json({ code: 'PGRST116', message: 'none' }, { status: 406 })) : Response.json(changed);
    }
    if (req.method !== 'GET') return Response.json([]);
    const { out, err } = await db().sql(`begin; set local role authenticated; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select coalesce(jsonb_agg(x), '[]') from (select ${columns} from public.${name} x ${where.length ? `where ${where.join(' and ')}` : ''} limit 50) x; commit;`);
    const list = errCode(err) ? [] : rows(out);
    return req.headers.accept?.includes('object') ? (list[0] ? Response.json(list[0]) : Response.json({ code: 'PGRST116', message: 'none' }, { status: 406 })) : Response.json(list);
  };
  /** Just enough of the file store: a file comes in and is signed for only if the policies of `storage.objects` let this person. */
  const files = new Map();
  const store = async (uid, req, bytes) => {
    const as = async (sql) => { const { out, err } = await db().sql(`begin; set local role authenticated; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; ${sql}; commit;`); return errCode(err) ? null : out; };
    const what = decodeURIComponent(req.url.split('/storage/v1/')[1].split('?')[0]).split('/').slice(1); // without `object`
    if (req.method === 'GET') return files.get(what.slice(1).join('/')) ?? new Response('{}', { status: 404 });
    if (what[0] === 'sign') {
      const seen = JSON.parse((await as(`select coalesce(jsonb_agg(name), '[]') from storage.objects where bucket_id = ${lit(what[1])}`)) || '[]');
      return Response.json(JSON.parse(bytes.toString()).paths.map((path) => (seen.includes(path) ? { path, signedURL: `/object/sign/${what[1]}/${path}?token=x`, error: null } : { path, signedURL: null, error: 'none' })));
    }
    if ((await as(`insert into storage.objects (bucket_id, name) values (${lit(what[0])}, ${lit(what.slice(1).join('/'))})`)) === null) return Response.json({ error: 'Unauthorized' }, { status: 403 });
    files.set(what.join('/'), { type: req.headers['content-type'] ?? 'image/jpeg', bytes });
    return Response.json({ Key: what.join('/') });
  };
  const api = createServer((req, res) => {
    const parts = [];
    req.on('data', (d) => { parts.push(d); });
    req.on('end', () => void (async () => {
      const raw = Buffer.concat(parts);
      const body = raw.toString();
      const uid = userOf(req.headers.authorization);
      const [, fn] = req.url.split('/functions/v1/');
      if (req.url.startsWith('/auth/v1/') && req.url !== '/auth/v1/user') { res.statusCode = 404; return res.end('{}'); }
      let r;
      if (req.method === 'OPTIONS') r = new Response('');
      else if (req.url === '/auth/v1/user') r = uid ? Response.json({ id: uid, aud: 'authenticated', email: 'l@x.co', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }) : new Response('{}', { status: 401 });
      else if (fn) r = functions[fn] ? await functions[fn](new Request(`http://x${req.url}`, { method: req.method, headers: req.headers, body })) : new Response('{}', { status: 404 });
      else if (req.url.startsWith('/storage/v1/')) {
        const f = await store(uid, req, raw);
        if (f instanceof Response) r = f;
        else { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Content-Type', f.type); return res.end(f.bytes); }
      }
      else if (req.url.startsWith('/rest/v1/') && !req.url.includes('/rpc/')) r = await rest(uid, req, body);
      else {
        const name = req.url.split('/rpc/')[1];
        asked.push(name);
        const c = await call('authenticated', uid, name, JSON.parse(body));
        r = c.error ? Response.json({ message: c.error }, { status: 400 }) : Response.json(c.value);
      }
      res.statusCode = r.status;
      res.setHeader('Content-Type', 'application/json');
      for (const [k, v] of [['Origin', '*'], ['Headers', '*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, range'], ['Methods', '*']]) res.setHeader(`Access-Control-Allow-${k}`, v);
      res.end(await r.text());
    })().catch((e) => { res.statusCode = 500; res.end(JSON.stringify({ message: String(e) })); }));
  }).listen(port);
  // Several tests may start at the same time on one database: one after the other here.
  await admin('begin; select pg_advisory_xact_lock(58201); grant usage on schema public, auth to service_role; commit;');
  await admin("update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');");
  const person = async (name = 'T') => {
    const u = randomUUID();
    await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','l-${u.slice(0, 13)}@x.co','{"username":"l_${u.slice(0, 8)}${u.slice(9, 13)}","display_name":"${name}"}');`);
    return u;
  };
  const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
  return {
    url: `http://127.0.0.1:${port}`, admin, call, person, asked,
    client: (uid, fn, args) => call('authenticated', uid, fn, args),
    /** The database as an Edge Function sees it. */
    service: async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/v1/user')) return Response.json({ id: userOf(init.headers.Authorization) });
      const r = await call('service_role', null, url.split('/rpc/')[1], JSON.parse(init.body));
      return r.error ? Response.json({ message: r.error }, { status: 400 }) : Response.json(r.value ?? null);
    },
    async room(game, players, settings = {}) {
      const id = ok(await call('authenticated', players[0], 'game_create_room', { game, room_name: 'T', room_visibility: 'public', room_settings: settings }));
      for (const p of players.slice(1)) ok(await call('authenticated', p, 'game_join_room', { room: id }));
      return id;
    },
    async start(id, players) {
      for (const p of players.slice(1)) await call('authenticated', p, 'game_set_ready', { room: id, ready: true });
      const session = ok(await call('authenticated', players[0], 'game_start', { room: id }));
      if (session !== id) return session;
      // Empty places: the hall asks everybody first (docs/GAME-HALLS.md). The match begins as soon as all have said yes to the computer.
      for (const p of players) ok(await call('authenticated', p, 'game_hall_vote', { room: id, choice: 'bots' }));
      return admin(`select id from public.game_sessions where room_id = '${id}' order by started_at desc limit 1;`);
    },
    stop: () => { api.close(); api.closeAllConnections(); for (const p of pool) p.close?.(); },
  };
}
