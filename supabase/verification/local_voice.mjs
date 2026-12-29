// 20270210000000_voice.sql against a LOCAL throwaway Postgres: what the voice server may learn about a person in a room, and that nobody learns more.
// createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 voice && node supabase/verification/local_referee.mjs voice none && node supabase/verification/local_voice.mjs voice
// The voice chat itself, with real browsers: tools/voice/live.mjs.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'voice';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 700)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const UP = 'migrations/20270210000000_voice.sql';
check('applies twice', file(UP) === '' && file(UP) === '');
const db = await liveDb(DB, 18761);
const access = async (u, room) => { const r = await db.client(u, 'voice_access', { topic: `game:${room}` }); return r.value ?? r; };

const [a, b, c, d] = await Promise.all([0, 1, 2, 3].map(() => db.person()));
const room = await db.room('vampire', [a, b, c]);
let x = await access(a, room);
check('in the lobby: everybody talks', x.ok === true && x.stage === 'lobby' && x.session === null && x.judged === true && x.say === true && x.blocked.length === 0 && x.role === 'player', x);
check('the people of the room, no name and nothing else about them', [...x.here].sort().join() === [a, b, c].sort().join() && Object.keys(x).sort().join() === 'blocked,here,judged,ok,role,say,session,stage', x);
check('a stranger learns nothing', JSON.stringify(await access(d, room)) === '{"ok":false}');
check('without a login nobody may even ask', (await db.call('anon', null, 'voice_access', { topic: `game:${room}` })).error !== undefined);
check('nonsense is refused quietly', (await Promise.all(["game:' or 1=1 --", 'chat:x', '', `game:${room}x`].map((t) => db.client(a, 'voice_access', { topic: t })))).every((r) => r.value?.ok === false));
check('a game without secrets is open', (await access(d, await db.room('ludo', [d]))).judged === false);
const said = JSON.parse(await db.admin("select jsonb_agg(id order by id) from public.games where manifest->>'voice' = 'judged';"));
check('nine games say themselves who may talk', said.filter((g) => g !== 'nightfall').join() === 'balloons,copsrobbers,dodgeball,forbidden,giantball,hideseek,sketch,starship,vampire', said);

await db.admin(`insert into public.user_blocks(blocker_id, blocked_id) values('${a}', '${b}');`);
check('a block counts in both directions, and only for the two', (await access(a, room)).blocked.join() === b && (await access(b, room)).blocked.join() === a && (await access(c, room)).blocked.length === 0);
const add = (scope) => db.admin(`insert into public.user_restrictions(user_id, kind, reason, starts_at, ends_at) values('${c}', '${scope}', 'test', now() - interval '1 minute', now() + interval '1 hour');`);
await add('chat');
x = await access(c, room);
check('whoever may not write in chats hears, but is not heard', x.ok === true && x.say === false, x);

const session = await db.start(room, [a, b, c]);
x = await access(a, room);
check('during the match: which one it is', x.stage === 'playing' && x.session === session, x);
await db.client(b, 'game_leave_room', { room });
check('whoever left is out, and the others see it', (await access(b, room)).ok === false && !(await access(a, room)).here.includes(b));
await add('games');
check('whoever may not play is out', (await access(c, room)).ok === false);

check('rollback: the function and the marks are gone', file('rollback/20270210000000_voice.down.sql') === '' && (await db.client(a, 'voice_access', { topic: `game:${room}` })).error !== undefined && (await db.admin("select count(*) from public.games where manifest ? 'voice';")) === '0');
check('and forward again', file(UP) === '' && (await access(a, room)).ok === true);
db.stop();
console.log(failed ? `\n${failed} failed` : `\nall ${passed} passed`);
process.exit(failed ? 1 : 0);
