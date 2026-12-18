# Phase 9 + 10: repository audit (2026-12-18)

Written before any Phase 9/10 code, from the repository at `main` `0c4fa85` and the commands listed at the end. It describes what the
code **is**, not what earlier documents hoped. Status words: `MOCK`, `UI_ONLY`, `BACKEND_CONNECTED`, `REALTIME_CONNECTED`,
`DEVICE_TESTED`, `PRODUCTION_READY` (RULES.md A.8).

## 1. Stack as installed
| Item | Value (from `package.json` / `app.json`) |
| --- | --- |
| Expo SDK | `expo ~58.1.2`, `expo-router ~58.0.35` |
| React Native / React | `0.88.1` / `19.3.0` (expo-doctor expects `0.88.2`, known since Phase 5) |
| TypeScript | `~6.0.3`, `strict`; `npx tsc --noEmit` clean at `0c4fa85` |
| Data | `@supabase/supabase-js ^2.120`, `@tanstack/react-query ^5.108`, `zustand ^5.1` |
| 3D | `three ^0.166.1` + `expo-gl ~58.0.4` |
| Tests | `node --test` (1168 tests, 0 failed, 0 skipped at `0c4fa85`); local SQL scripts in `supabase/verification/` |
| Lint | **none** (no ESLint config, no `lint` script; PROJECT_PROGRESS §5 #8) |
| CI | `ci.yml` (tsc, studio tsc, `npm test`), `deploy.yml` (db push, 2 Edge Functions, EAS Update), `web.yml`, `baseline-migrations.yml` |
| Identity | iOS `app.socialhub.mobile`, Android `app.socialhub.mobile`, version `0.1.0`, `runtimeVersion: appVersion`, no `buildNumber` / `versionCode` |
| Env | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (`src/core/config/env.ts`); no environment name; one Supabase project (production) |

## 2. Phases 1-8 as found
| Phase | What exists | Honest status | Gaps relevant to Phase 9/10 |
| --- | --- | --- | --- |
| 1 Shell + venue engine | Module registry, contribution slots, design system, pure venue engine | `MOCK`/`UI_ONLY` (engine is data) | none |
| 2 Auth + profiles | Email sign-up/in, profiles, `user_settings`, `user_privacy_settings`, demo mode | `BACKEND_CONNECTED` | **No account deletion at all** (no RPC, no Edge Function, no screen); stores require it |
| 3 Avatar + social graph | Friend requests, `user_blocks` + `block_user`/`unblock_user`/`list_blocked_users`, blocked-users list in Friends | `BACKEND_CONNECTED` | No personal mute; no rate limit on friend requests (only "50 pending") |
| 4 Realtime world | Rooms, kick (5-min ban), permanent ban, mute (≤24 h), moderators (host only), lock via `update_room(status)`, automatic host hand-over on leave | `REALTIME_CONNECTED` (3 users, one machine) | No explicit host transfer, no timed ban, **no record of moderation actions**, no room reports, no rate limit on room creation/join |
| 5 Chat + communities | One message core, `chat_reports` (message reports, community staff review), community roles owner/admin/moderator/member, ban/unban/mute, `_check_rate` + `chat_limits` | `BACKEND_CONNECTED` / `REALTIME_CONNECTED` | Reports only for messages; only community staff see them; DM/group reports have **no reviewer**; no audit history |
| 6 Events | Event DB + screens, roles host/co-host/moderator | `BACKEND_CONNECTED` (code; not on a phone) | Voice/video: interface only. No event reports, no rate limit on event creation |
| 7 Games | Server-authoritative engine, rooms, invites, quick match, rate limits | `REALTIME_CONNECTED` (Node + browser) | No game reports |
| 8 Economy | Ledgers, wallet, store, gifts, missions, seasons, `economy_flags` (caps, big rewards), `economy_admin_adjust` (service role only) | `LOCAL_SQL_VERIFIED` (merged; live run not done) | Flags are "for the owner to read with SQL"; no monitoring UI; no audited admin path |

## 3. Trust and safety: what exists and what is missing
**Exists (reused, not rewritten):** `user_blocks` and `is_blocked_between` enforced in SQL for profiles, friend requests, DMs, rooms,
events, games; room staff functions; community role matrix (`chat_role_permissions`) with strict rank checks; `_check_rate` with an
advisory lock (exact under concurrency); `chat_reports`; `economy_flags`; the moderation module is a 3-line **scaffold** (`status: planned`).

**Missing (Phase 9 scope):**
1. **No platform staff role.** Nobody can act across the platform; DM/group reports are read by no one.
2. No unified report store or taxonomy; no statuses beyond open/resolved/dismissed; no notes, assignment, escalation, evidence snapshot.
3. No account-level enforcement: no suspension, no restriction, no appeal. A banned room user can use everything else.
4. No moderation history, no admin audit log, no security events.
5. No personal mute.
6. Rate limits missing on friend requests, room creation, room joins, event creation, appeals.
7. No admin UI of any kind.

**Security weaknesses found:**
- `resolve_chat_report` only handles community reports; DM and group reports can never be reviewed (silent dead end).
- `economy_admin_adjust` has no actor and no audit record beyond the ledger row (service role only, so not client-reachable).
- A function that raises rolls back its own logging (no autonomous transactions, no `pg_net`): failed attempts cannot be logged
  from inside a function that then raises. Phase 9 functions therefore **return** a denial after logging instead of raising.
- Supabase Auth rate limits (sign-in, sign-up, OTP) live in the dashboard, not in the repository: not verifiable from here.

## 4. Performance and release (Phase 10 input)
- Start-up: every module is imported by `src/features/index.ts` at boot (Expo Router single bundle); start-up trail exists (`src/core/diagnostics`).
- Lists: most screens render `.map()` inside `ScrollView` (`Screen`), not virtualised lists; several services page with cursors already (wallet, chat `after_seq`).
- Query client: `src/services/queryClient.ts` (see Phase 10 report for its defaults).
- Errors: `reportError` seam with scrubbing exists; **no sink installed** (nothing leaves the device).
- Analytics: **none**.
- Network: no connectivity state, no offline indicator; TanStack Query default retries.
- 3D: budget doc exists (`docs/MOBILE-3D-PERFORMANCE.md`), nearest-N avatars, decor merge limits; no quality profiles.
- No device benchmarks exist anywhere; none may be invented.

## 5. Constraints for this work
- The production Supabase project (`utidpxgtiqmxdxtbkojc`) is **not reachable** from this session: the Management API answers
  "Your account does not have the necessary privileges" for it; the token only reaches the old test project. So migrations are
  verified on a **local throwaway Postgres 16** (the project's standard, RULES D.2) and are applied by `deploy.yml` after a merge.
- No phone: nothing here may be called `DEVICE_TESTED`.
- Expo Go: no native modules beyond SDK 58's Expo Go set; native crash reporting needs a development build.

## 6. Dependencies of Phase 9/10 on earlier phases
| Needs | Provided by | State |
| --- | --- | --- |
| Blocking in SQL | Phase 3 | complete; reused |
| Room staff and bans | Phase 4 | complete; extended (timed ban, host transfer, audit trigger) |
| Community roles | Phase 5 | complete; extended (audit trigger, history) |
| Rate limiter | Phase 5 + `20261101` | complete; reused with new actions |
| Economy ledger and flags | Phase 8 | merged, live state unverified; monitoring reads it, adjustments go through its ledger |
| Account deletion | Phase 2 | **absent**; built in Phase 10 |

Commands used: `git log`, `gh api repos/.../pulls`, `grep` over `supabase/migrations`, `npx tsc --noEmit`, `npm test`, Management API probes.
