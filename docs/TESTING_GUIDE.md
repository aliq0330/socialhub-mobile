# Testing guide

What each kind of test proves, how to run it, and what is still not covered. Status labels follow RULES.md: a feature is
`DEVICE_TESTED` only after a run on a real phone, never because tests pass.

## 1. Commands
```bash
npm ci
npx tsc --noEmit                      # types (strict); must be clean
npm run lint                          # ESLint (eslint-config-expo); 0 errors required, warnings allowed (see §3)
npm test                              # node --test: unit, engine, service, contract tests (no backend needed)
npm run i18n:check                    # every UI string translated (tr + en), no hard-coded text
node tools/check-migrations.mjs       # migration names, rollbacks, RLS on every new table, no secrets
npm run studio:check                  # garment studio
npx expo-doctor                       # dependency versions against the Expo SDK (informational, see KNOWN_LIMITATIONS)
npx expo export --platform ios --output-dir /tmp/export-ios      # never into the repository
```

## 2. Layers
| Layer | Where | Proves | Does not prove |
| --- | --- | --- | --- |
| Unit / engine | `src/**/__tests__/*.test.ts` | pure logic: policies, state machines, mappers, quality profiles, analytics sanitising, retry policy | anything on a device |
| Contract | tests that read SQL files (moderation parity, analytics schema parity) | the app and the database agree on names, limits, statuses | that the live database has the migration |
| Service | services with fake Supabase clients (`__tests__/fakes.ts`, the Edge Function handlers with a fake `fetch`) | requests and error mapping | the real network |
| Database (local) | `supabase/verification/local_*.py` on a throwaway Postgres 16 | RLS, grants, functions, triggers, rollback + re-apply, regressions of earlier phases | the live project's state, Supabase Auth/Storage behaviour |
| Live (opt-in) | `supabase/verification/live_*.py|mjs` | real Supabase with real independent users | anything when not run; they need credentials and are never run against production without the owner |
| Bundle | `expo export` | the app bundles for iOS/Android/web | that it runs on a phone |
| Web smoke | Chromium (Playwright) against the web export | screens open, texts translated, no page errors, offline notice | native behaviour, 3D on a phone |
| Device | Expo Go on the owner's iPhone via EAS Update | real behaviour | only what the owner tried and reported |

## 3. CI (`.github/workflows/ci.yml`, every pull request)
- `check`: install, both type checks, lint, unit tests, translations, migration check, `expo-doctor` (reported, not blocking: the
  known patch mismatch in KNOWN_LIMITATIONS).
- `database`: starts a throwaway Postgres on the runner and runs the Phase 9 and Phase 10 verification scripts (every earlier migration
  applied first, then rollback + re-apply). It never connects to Supabase.
- `export`: iOS and Android bundles; sizes go to the job summary.

ESLint: Expo's recommended rules. The React Compiler rules of `eslint-plugin-react-hooks` 7 are warnings, not errors, because the app
does not use the React Compiler and the patterns they flag (props mirrored in a ref for the 3D render loops, timers in effects) are
deliberate. `rules-of-hooks` remains an error. 733 warnings exist (2026-12-28); new code should not add more.

## 4. Running the database checks locally
```bash
# once: a throwaway cluster on port 5544 (never your real database)
initdb -D /tmp/pgdata5544 -U postgres -A trust && pg_ctl -D /tmp/pgdata5544 -o "-p 5544 -k /tmp" -l /tmp/pg.log start
createdb -h /tmp -p 5544 -U postgres ts  && python3 supabase/verification/local_trust_safety.py ts     # Phase 9: 195 checks
createdb -h /tmp -p 5544 -U postgres rel && python3 supabase/verification/local_release_phase10.py rel # Phase 10: 87 checks
```
The other `local_*.py` scripts cover Phases 2-8 (`supabase/verification/README.md`).

## 5. Phone test plan (owner, Expo Go, after the merge and the EAS update)
Write the result into PROJECT_PROGRESS.md; only then may a feature be called `DEVICE_TESTED`.
1. Settings → About: version, environment ("Production" once `EXPO_PUBLIC_APP_ENV` is set), no "Build settings" warning.
2. Airplane mode on: the "No connection" notice appears within a few seconds of using the app; off: it disappears, lists refresh.
3. Settings → 3D graphics (or inside a room: menu → Graphics quality, it counts at once): Very low / Low / Medium / High / Automatic; look at a room with each; note smoothness and battery warmth.
4. Settings → Usage data: switch off and on (no visible change expected).
5. Delete account with a **throwaway** account (never the owner's): type the username, confirm, the app returns to the welcome screen;
   signing in again with that e-mail fails.
6. Phase 9: report a profile, mute someone, open Settings → Safety; with the admin account open the staff panel.

## 6. Not covered by any automated test
Native crashes, real-device performance, push notifications, store builds, rooms with more than 3 real users, voice
on a phone (video does not exist), Supabase plan quotas.
