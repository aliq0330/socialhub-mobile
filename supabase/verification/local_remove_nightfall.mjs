// 20270220000000_remove_nightfall.sql against LOCAL throwaway Postgres 16 databases with every earlier migration applied: nothing of the game is left,
// everything else is untouched, a database where it was played keeps what people earned, and the rollback brings the rows back.
//   createdb -h /tmp -p 5544 -U postgres -T <migrated db> nf1 && createdb -h /tmp -p 5544 -U postgres -T <migrated db> nf2
//   node supabase/verification/local_remove_nightfall.mjs nf1 nf2
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const [CLEAN, USED] = [process.argv[2] ?? 'nf1', process.argv[3] ?? 'nf2'];
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270220000000_remove_nightfall';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 700)); };
const psql = (db, args) => { try { return { out: execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', db, '-qAt', '-v', 'ON_ERROR_STOP=1', ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(), err: '' }; } catch (e) { return { out: '', err: String(e.stderr) }; } };
const sql = (db, text) => psql(db, ['-c', text]);
const file = (db, f) => psql(db, ['-f', `${ROOT}${f}`]).err;
const UP = `migrations/${NAME}.sql`;
const DOWN = `rollback/${NAME}.down.sql`;
/** Every row of every table that names a game, as one text per table. */
const picture = (db, mine) => {
  const tables = ['games:id', 'economy_scopes:id', 'game_reward_configs:game_id', 'game_item_categories:game_id', 'game_items:game_id', 'missions:game_id', 'achievements:game_id'];
  return Object.fromEntries(tables.map((t) => { const [name, col] = t.split(':'); return [name, sql(db, `select count(*) || ':' || coalesce(md5(string_agg((to_jsonb(x) - 'created_at' - 'updated_at')::text, '|' order by (to_jsonb(x) - 'created_at' - 'updated_at')::text)), '') from public.${name} x where (x.${col} = 'nightfall') = ${mine}`).out]; }));
};
const shop = (db) => sql(db, "select (select count(*) from public.game_store_products where item_id like 'nightfall%') || ',' || (select count(*) from public.game_unlock_rules where item_id like 'nightfall%')").out;

const others = picture(CLEAN, false);
const before = picture(CLEAN, true);
check('it was there', before.games.startsWith('1:') && before.game_items.startsWith('13:') && shop(CLEAN) === '13,13', { before, shop: shop(CLEAN) });
check('applies twice', file(CLEAN, UP) === '' && file(CLEAN, UP) === '');
check('nothing of it is left', Object.values(picture(CLEAN, true)).every((x) => x === '0:') && shop(CLEAN) === '0,0', picture(CLEAN, true));
check('the other games are untouched', JSON.stringify(picture(CLEAN, false)) === JSON.stringify(others));
check('38 games are offered', sql(CLEAN, 'select count(*) from public.games where is_active').out === '38');
const down = file(CLEAN, DOWN);
check('the rollback runs twice', down === '' && file(CLEAN, DOWN) === '', down);
const again = picture(CLEAN, true);
const off = Object.keys(before).filter((k) => again[k] !== before[k] && k !== 'game_reward_configs');
check('and brings every row back as it was', off.length === 0 && again.game_reward_configs.startsWith('1:') && shop(CLEAN) === '13,13', { off, before, again });
check('the others still untouched', JSON.stringify(picture(CLEAN, false)) === JSON.stringify(others));

const u = randomUUID();
sql(USED, `insert into auth.users(id,email,raw_user_meta_data) values('${u}','n-${u.slice(0, 13)}@x.co','{"username":"n_${u.slice(0, 8)}","display_name":"N"}')`);
const owned = sql(USED, `insert into public.game_item_ownership(user_id, item_id, game_id, source) values('${u}','nightfall_weapon_gold','nightfall','purchase')`);
check('somebody owns one of its goods', owned.err === '', owned.err);
check('applies there too', file(USED, UP) === '');
check('what the person owns stays, the game is off', sql(USED, "select (select count(*) from public.game_item_ownership where game_id = 'nightfall') || ',' || (select is_active from public.games where id = 'nightfall') || ',' || (select count(*) from public.missions where game_id = 'nightfall' and is_active) || ',' || (select count(*) from public.game_items where game_id = 'nightfall' and is_active)").out === '1,false,0,0');
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
