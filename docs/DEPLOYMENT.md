# Deployment: from GitHub to Supabase and to the phone

Status (2026-12-28): **in daily use.** The workflow has run more than 230 times and 97 of the last 100 runs succeeded; it applies the migrations and deploys
the Edge Functions, the Cloudflare Workers (rooms, games, voice) and the app bundle. See *Lessons from the first runs* below. A real rollback on production was never needed or tried.

## The three paths

```
git push / PR  ──►  GitHub            (code only; nothing else happens)
merge to main  ──►  .github/workflows/deploy.yml
                      1. checks            tsc + unit tests
                      2. database-plan     supabase db push --dry-run   (prints what WOULD run; refuses if the history is not baselined)
                      3. database          supabase db push             (only if something is pending; waits for approval if you set reviewers)
                      4. app               eas update --branch preview  (only after the database, rooms and files jobs)
                      5. functions         supabase functions deploy subway-verify --no-verify-jwt --use-api --yes  (same condition as app)
                      6. rooms             wrangler deploy of server/rooms to Cloudflare, only when its code changed (same condition; needs CLOUDFLARE_API_TOKEN and
                                           CLOUDFLARE_ACCOUNT_ID, otherwise it warns and skips: docs/ROOMS-SERVER.md)
                      7. files             the wardrobe's files to Cloudflare, only when they changed, before the app; it FAILS without those two secrets,
                                           because an app without its clothes must not go out (docs/ONLINE-FILES.md); web.yml waits for the same files
```
The Edge Function checks the user itself (`/auth/v1/user`), so JWT verification at the gateway is off. It reads `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEYS`), which Supabase provides to every function; the workflow sets one secret, `OKEY_BANK_SECRET`, made at random once and shared with the games Worker (`docs/GAMES-SERVER.md`).
First deployed by hand on 2026-12-12 (version 3 is the current bundle).
`ci.yml` runs type check + tests on every pull request with no secrets.
`web.yml` (separate, also on merge to `main`) builds the web version and writes it to the `gh-pages` branch for GitHub Pages; see `docs/WEB.md`.

## One-time setup (about 10 minutes, all doable from a browser)

1. **Create three GitHub secrets** (repo → Settings → Secrets and variables → Actions → New repository secret). Type the values yourself; they are never shown again.
   | Name | Where it comes from |
   | --- | --- |
   | `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens → generate a NEW token (do not reuse one that was ever pasted in a chat) |
   | `SUPABASE_DB_PASSWORD` | Supabase → Project Settings → Database → database password (reset it there if you do not know it; this only affects direct database logins, not the app) |
   | `EXPO_TOKEN` | expo.dev → Account settings → Access tokens → create a token |
2. **Add an approval gate (recommended).** Repo → Settings → Environments → New environment `production` → tick *Required reviewers* and add yourself.
   Then the migration step waits for your tap, after you have read the dry-run output in the previous job. There is only one Supabase project and it is production, so this is the safety net.
3. **Baseline the migration history (once).** The first migrations were applied by sending SQL directly, so Supabase has no record that they ran
   (the table `supabase_migrations.schema_migrations` does not exist). Without a baseline, `db push` would try to run them again.
   After merging every pull request whose migrations are ALREADY applied to the live database (for Phase 4 that is PR #5):
   Actions → *Baseline migration history* → Run workflow → type `BASELINE`. It records every migration file on `main` as applied; it touches no data or schema.
   Until this is done the Deploy workflow refuses to apply anything (it detects the first migration in the plan and stops with an explanation).
4. Merge order matters once: **merge the pull requests that contain already-applied migrations first, baseline, then rely on the pipeline.** A migration file that
   is live but missing from `main` makes `db push` stop with "Remote migration versions not found".

## Moving to a brand-new EMPTY Supabase project (done once on 2026-12-13: Singapore -> Frankfurt)
1. Create the project (Data API on, RLS on new tables on, "Grant API access to new tables automatically" on) and set the Auth options from `docs/SUPABASE-SETUP.md`.
2. Put the NEW project's database password into `SUPABASE_DB_PASSWORD`; make sure `SUPABASE_ACCESS_TOKEN` can see the new project (an old, narrower token fails in `supabase link` with "does not have the necessary privileges").
3. Change `SUPABASE_PROJECT_REF` in `deploy.yml` and `baseline-migrations.yml`, the URL/key in `supabase/verification/*`, `.mcp.json`, `CLAUDE.md`.
4. Actions -> *Deploy* -> Run workflow on the branch with **fresh_project** ticked: applies every migration (and records them, so no baseline run is needed) and deploys the Edge Functions; it never publishes the app.
5. Compare old and new (tables, policies, functions, buckets, effective grants) before pointing the app at it; then change the EAS `preview` variables and publish.

## After setup
- Write a migration in `supabase/migrations/<timestamp>_name.sql` (plus a rollback file and verification as in earlier phases), open a PR, review, merge.
  The pipeline plans, waits for your approval, applies, then publishes the app.
- Rollback is NOT automatic. A migration that breaks production needs its rollback file applied by hand (or a new corrective migration).
- Migrations must stay backward compatible for one release: the database is updated before the new app reaches phones, and old app versions keep running against it.

## Lessons from the first runs (all on GitHub, 2026-12-09)
- Supabase CLI 3.x targets the local stack unless `--remote` is given (first run was a false green; fixed in PR #7).
- Supabase CLI 3.x refuses hosted changes without `--yes` when there is no terminal ("Confirmation required ... Nothing was changed"). The Baseline workflow hit this and
  changed nothing. `--yes` is now passed to `migration repair` (after you typed `BASELINE`) and to `db push` (after the `production` approval gate).
- The dry run on the real project correctly listed all four migrations as pending, which is what the baseline guard is for.

## Known limits and unknowns
- The Supabase CLI is installed as `latest`; pin a version in the workflows if a release ever breaks the plan parsing.
- `db push` needs the database host to be reachable from GitHub runners; Supabase's direct host is IPv6-only on some plans. If the first run cannot connect,
  use the pooler connection string (see Supabase docs) — not verified here.
- The Expo step reads the `preview` EAS environment for `EXPO_PUBLIC_*` values (already created for this project).
- `eas update` modifies `package.json` on the runner (re-adds `expo-updates`); the runner is discarded, so nothing is committed.
- The `.mcp.json` file points a Supabase MCP connector at this project in **read-only** mode. The server URL format was written from memory of Supabase's docs
  and has not been tried; authentication happens in a browser on first use. Remove it if it does not work; nothing depends on it.
