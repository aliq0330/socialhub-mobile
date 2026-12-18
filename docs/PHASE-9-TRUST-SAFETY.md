# Phase 9: Trust, Safety & Moderation

Branch `phase-9-trust-safety-moderation` (from `main` `0c4fa85`). Audit written first: `docs/PHASE-9-10-AUDIT.md`.
Status words follow RULES.md A.8. Nothing in this phase ran on a phone or against the production database (see §9).

## 1. What was built
| Area | Where | Status |
| --- | --- | --- |
| Database: 12 tables, enforcement and logging triggers, 74 functions | `supabase/migrations/20261219000000_trust_safety_phase9.sql` (+ rollback) | `LOCAL_SQL_VERIFIED` (195/195, §8) |
| Client module `moderation` (types, policy mirror, mappers, service, hooks) | `src/features/moderation/` | code complete, `tsc` clean, unit tests |
| Report sheet for every target kind, used on profiles, 3D rooms, communities, events | `components/ReportSheet.tsx`, `ProfileSafetySection.tsx`; world `ProfileCard`, `CommunityScreen`, `EventDetailScreen` | `UI` over a local-verified backend |
| Personal mute, my reports, account status + appeals, restriction banner | `screens/MutedPeopleScreen.tsx`, `MyReportsScreen.tsx`, `AccountStatusScreen.tsx`, `components/RestrictionBanner.tsx` | same |
| Staff panel: dashboard, users, user detail, reports queue + detail, appeals, security events, audit, rooms, communities, economy, staff | `screens/admin/*` (17 routes under `app/admin`, `app/safety`) | same |
| Enforcement error texts in every module (chat, communities, games, events, rewards, friends, world, profile) | `shared/utils/messagingErrors.ts`, `friends/errors.ts`, `world/services/supabase/errors.ts`, `account/errors.ts` | unit tests |

The app ships **no mock moderation**: without a configured backend and a real account the screens say "sign in" and do nothing.
Pretend reporting would make people think they were protected.

## 2. Roles and who decides
- **Platform staff** live in `platform_staff (user_id, role admin|moderator)`. RLS on, no client privileges. The phone learns its own role only through
  `my_staff_role()`; the role decides what is *shown*. Every `admin_*` function checks it again (`_staff_gate`), and a suspended staff member has no powers.
- **Bootstrap of the first admin** (the owner, once, in the Supabase SQL editor; there is no client path):
  ```sql
  insert into public.platform_staff (user_id, role) values ('<auth user id>', 'admin');
  ```
  After that, admins grant roles in the app (User → Staff role). Nobody can change their own role or act on their own account.
- **Rank rule:** staff act only on accounts of a strictly lower rank (admin > moderator > user).
- **Moderators** may restrict for at most `mod_max_minutes` (10080 = 7 days), never permanently, never the economy; they cannot settle an
  escalated report, reopen a finished one, lift an admin's restriction, read the audit log, close a community or adjust coins.
- **Room hosts/moderators and community staff** keep their Phase 4/5 powers (unchanged functions). Phase 9 adds `transfer_room_host`,
  `ban_user_for` (timed room ban, 1–43200 min) and moderation history (`list_room_moderation`, `list_community_moderation`).
- A refusal is returned as `{"error":"forbidden"}` (not raised), so the refused attempt is still written to `security_events`
  (`unauthorized_access`, de-duplicated per hour). Raising would roll the log back.

## 3. Reports
- One store, `user_reports`, for 11 target kinds: `user, profile, message, conversation, community, community_member, room, room_participant, event, game_room, economy`.
- **Taxonomy** in `report_reasons` (13 seeded reasons, each with the kinds it applies to and a severity 1–4). New reasons are rows, not code;
  an unknown reason id shows "Something else" in the app until it gets a translation.
- `submit_report(kind, target_id, reason, description, context_id, evidence_ids)`: the server checks that the reporter can see the target
  (member of the conversation/community/room, visible event, etc.), finds the owner itself (never trusts the client), snapshots evidence
  (`report_evidence`, ≤ 8000 bytes; up to 5 extra messages of the same conversation), and sets the priority from the reason's severity (+1 when two or more people reported the same target in 24 h).
- **Duplicates:** one open report per reporter and target (partial unique index); a repeat returns `{id, duplicate: true}`.
- **Statuses:** `pending → under_review → escalated / action_taken / dismissed → closed`; the allowed moves are `_report_transition_ok`
  (mirrored in `domain/policy.ts` and compared with the SQL by a test). A decision needs a written resolution; staff never decide their own report.
- **Phase 5 chat reports** (`chat_reports`, message reports from chat) are mirrored into `user_reports` by a trigger, and a staff decision
  is written back, so DM/group reports finally have a reviewer.
- Notes (`report_notes`, staff only), assignment, and the history (from the audit log) are on the report detail screen.
- The reporter is notified (`report_update`) when the report is decided; the reported person is never told who reported them.

## 4. Restrictions, suspensions, appeals
- `user_restrictions(kind, starts_at, ends_at null = permanent, reason, report_id, created_by, revoked_*)`, kinds:
  `suspended, chat, social, community, room, events, games, economy, report`. A suspension blocks everything.
- **Enforced on the server** by BEFORE INSERT triggers on the existing tables, so the old Phase 3–8 functions are covered without editing them:
  messages + conversations (chat), friendships (social), communities + community_members (community), virtual_rooms + room_participants (room),
  world_events (events), game_rooms + game_room_participants (games), user_gifts + store_purchases + daily_login_claims (economy),
  user_reports (report), profiles (a suspended account cannot edit; username changes are rate-limited). Codes: `account_suspended`, `account_restricted`.
- A suspension also removes the person from every live room and the match queue, sets `auth.users.banned_until` and deletes their
  `auth.sessions` (both inside exception guards: where the database role cannot touch `auth`, the triggers still refuse every write until the access token expires, about an hour).
- **Appeals:** one pending appeal per restriction, at most two when one was rejected, 3 per day (rate limit). Reviewed by someone other than the
  person who set it; moderators cannot overturn an admin. Approval lifts the restriction; the user is notified (`appeal_decided`, `restriction_lifted`).
- The person sees their standing in Settings → Safety → Account status and on a banner on Home and Settings; this works while suspended.

## 5. Blocking and personal mute
- **Block** is the Phase 3 `user_blocks` (unchanged; enforced in SQL everywhere). Settings → Safety → Blocked opens the Friends "blocked" tab.
- **Mute** (`user_mutes`, `mute_person` / `unmute_person`): the muted person's messages and mentions no longer create notifications for me
  (BEFORE INSERT trigger on `notification_events`). They are not told and nothing else changes.

## 6. Anti-abuse and security events
- New `chat_limits` rows (the Phase 5 `_check_rate` limiter with its advisory lock): friend_request 30/h, room_create 10/h, room_join 60/h,
  event_create 30/day, appeal 3/day, username_change 5/day, mute_person 60/h, staff_action 600/h.
- `security_events` (kind, severity, user, resource, detail, status open/investigating/resolved/dismissed, unique `dedupe_key`).
  Detectors (`_security_scan`, throttled to once per 5 minutes; runs when the dashboard or security list opens, or `admin_run_security_scan`):
  report abuse (≥ 10 reports/hour by one person), mass reporting (≥ 5 distinct reporters/day against one account), economy flags → suspicious rewards,
  gift bursts (≥ 20 in 10 min), message floods (≥ 300 in 10 min), many sessions (`auth.sessions`, guarded). Thresholds are `chat_limits` rows (`sec_*`).
- Refused staff calls, role changes and coin adjustments are recorded as security events too.

## 7. Audit, history and retention
- `admin_audit_log` (every staff action **and every staff read of private data**: user view, report view, wallet view) and `moderation_actions`
  (platform, room, community and chat actions, written by functions and by AFTER triggers on the Phase 4/5 tables) are **immutable**: a trigger
  refuses UPDATE and DELETE except inside `trust_safety_retention_purge()`. The one UPDATE it lets through is the
  `on delete set null` of a deleted account or report: only `actor_id` / `target_user_id` / `report_id` may change, and only to null,
  so deleting an account (also a staff member's) anonymises the history instead of failing.
- **Retention** (`trust_safety_retention_purge()`, service role only; schedule with pg_cron or run by hand from the SQL editor):
  resolved/dismissed security events after 365 days are deleted; evidence of finished reports after 180 days is redacted (the report and its decision stay);
  moderation actions after 3 years are deleted. The audit log is kept. Account deletion (Phase 10) must anonymise, not delete, these rows.
- Access: everything above is readable only through `admin_*` functions; the audit log only by admins.

## 8. Verification (run in this session)
| Check | Result |
| --- | --- |
| `supabase/verification/local_trust_safety.py` on a throwaway local Postgres 16 (all earlier migrations + this one applied twice) | **195 passed, 0 failed**: grants/RLS, staff gate, reporting for every kind incl. evidence surviving deletion, chat report mirror, workflow, restrictions blocking every path, moderator limits, appeals, expiry, revoke rules, mute, room and community moderation history, rate limits, security events, economy adjust idempotency, immutability (deleting an account anonymises the history instead of failing), retention, suspended staff lose powers, rollback + re-apply |
| Regression of earlier phases with Phase 9 applied (local) | economy 281/281 (incl. Phase 8 rollback/re-apply under Phase 9), events 144/144 (after raising `event_create` to 30/day: the Phase 6 test's organiser creates more than 10 events), games 184/184 |
| `npx tsc --noEmit` | clean |
| `npm test` | 1196 passed, 0 failed, 0 skipped (28 new moderation tests: SQL ↔ client parity of kinds/statuses/reasons/limits/transitions, mappers, every raised code has a text, every recorded action has an en+tr text) |
| `npm run i18n:check` | clean |

Run it: `createdb -h /tmp -p 5544 -U postgres ts && python3 supabase/verification/local_trust_safety.py ts` (Postgres 16 on port 5544, see the script header).

## 9. Not verified / open
- **Production:** the migration is **not applied**. This session's token cannot reach the production project (`utidpxgtiqmxdxtbkojc`:
  "Your account does not have the necessary privileges"). `deploy.yml` applies it after the PR is merged. After that, insert the first admin (§2).
- Whether `auth.users.banned_until` / `auth.sessions` can be changed by the migration role on Supabase was **not** verified (local shim only). The guard reports it (`auth_ban`, `sessions_revoked` in the result).
- No live multi-user run (`live_*.py`) for Phase 9; no phone. UI states were type-checked, not seen on a device.
- Push delivery of the new notifications does not exist (in-app list only, as for every notification).
- Report UI is wired to profiles, 3D room people, communities and events; messages keep the Phase 5 chat report (mirrored). Game rooms and
  conversations are reportable through the service but have no button yet.
- Thresholds are first guesses and are data (`chat_limits`); tune them after real traffic.
