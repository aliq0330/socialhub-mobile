// Static checks of supabase/migrations, run by CI (docs/TESTING_GUIDE.md). Exits 1 on any problem.
//  - file names: 14-digit timestamp + snake_case name, timestamps unique;
//  - every migration after the baseline has supabase/rollback/<name>.down.sql, and every rollback has its migration;
//  - every table a migration creates gets Row Level Security in the same file (RULES: RLS on every public table);
//  - no secret key, service-role JWT or database password in SQL.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const MIGRATIONS = join(ROOT, 'supabase', 'migrations');
const ROLLBACK = join(ROOT, 'supabase', 'rollback');
const BASELINE = '20260101000000_create_profiles';

const problems = [];
const migrations = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
const rollbacks = new Set(readdirSync(ROLLBACK).filter((f) => f.endsWith('.down.sql')).map((f) => f.slice(0, -'.down.sql'.length)));
const stamps = new Map();

for (const file of migrations) {
  const name = file.slice(0, -4);
  const m = /^(\d{14})_[a-z0-9_]+$/.exec(name);
  if (!m) problems.push(`${file}: name must be <14-digit timestamp>_<snake_case>.sql`);
  else if (stamps.has(m[1])) problems.push(`${file}: timestamp also used by ${stamps.get(m[1])}`);
  else stamps.set(m[1], file);
  if (name !== BASELINE && !rollbacks.has(name)) problems.push(`${file}: no supabase/rollback/${name}.down.sql`);

  const sql = readFileSync(join(MIGRATIONS, file), 'utf8');
  const code = sql.replace(/--[^\n]*/g, '');
  for (const t of code.matchAll(/create table (?:if not exists )?public\.([a-z0-9_]+)/gi)) {
    const table = t[1];
    const rls = new RegExp(`alter table (?:if exists )?(?:only )?public\\.${table}\\s+enable row level security`, 'i');
    const loop = new RegExp(`'${table}'`);
    if (!rls.test(code) && !(loop.test(code) && /enable row level security/i.test(code))) problems.push(`${file}: table public.${table} without RLS`);
  }
  if (/sb_secret_[A-Za-z0-9]/.test(sql)) problems.push(`${file}: contains a secret key (sb_secret_...)`);
  if (/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(sql)) problems.push(`${file}: contains a JWT`);
  if (/postgres(?:ql)?:\/\/[^\s'"]*:[^\s'"@]+@/i.test(sql)) problems.push(`${file}: contains a database URL with a password`);
}
for (const name of rollbacks) {
  if (!migrations.includes(`${name}.sql`)) problems.push(`supabase/rollback/${name}.down.sql: no matching migration`);
}

if (problems.length) {
  console.error(`Migration check failed (${problems.length}):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Migration check passed: ${migrations.length} migrations, ${rollbacks.size} rollbacks.`);
