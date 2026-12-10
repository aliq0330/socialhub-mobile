# Verification scripts

These are **test tools**, not app code. Nothing here ships in the app and nothing here holds a secret.

| Script | What it checks | Needs |
| --- | --- | --- |
| `local_rls.py` + `shim.sql` | Every Phase 3 RLS policy, grant, function and trigger against a throwaway **local** Postgres (81 checks). `shim.sql` provides the few Supabase objects (`auth.uid()`, roles, storage tables) Postgres lacks. | `psql` and a local Postgres on port 5544 (see the script header) |
| `live_rls.py` | Phase 2 policies through the real REST API (58 checks). | `SBT` env var |
| `live_p3.py` | Phase 3 policies, RPC functions and storage through the real API (58 checks). | `SBT` env var |
| `local_language.py` | Phase 5 `language_chosen_at` migration + rollback on a throwaway **local** Postgres (20 checks): column added nullable, existing rows unchanged, owner read/write/clear, other users and anon blocked, language tag pattern, identity column still read-only, rollback removes only the new column, re-apply works. **Not run against production.** | local Postgres (port 5544, db `t5`) |
| `local_avatar_creator.py` | 3D avatar creator migration `20260701000000` (`avatars.creator_config`) + rollback on a throwaway **local** Postgres 16 (26 checks): column jsonb nullable, existing rows untouched, owner insert/update/read, other users and anon blocked, identity column read-only, object/size/`sex`/`schemaVersion` checks, a full 230-morph config fits, rollback removes only the new column, re-apply works. **Not run against production.** | local Postgres (port 5544, db `t7`) |
| `local_room_creator_avatars.py` | 3D avatars in rooms: migration `20260710000000` (`list_room_creator_avatars`) + rollback on a throwaway **local** Postgres 16 (21 checks): idempotent apply, SECURITY DEFINER with empty search_path, members get the 3D looks of current members only, people without a 3D look are skipped, outsiders / signed-out / anon refused, joining and leaving update the list, blocks hide avatars both ways, the Phase 4 function still answers, rollback removes only the function, re-apply works. **Not run against production.** | local Postgres (port 5544, db `t8`) |
| `local_world.py` + `shim_realtime.sql` | Phase 4 world migration on a throwaway local Postgres: RLS, RPCs, lease/sweep, host handover, races (109 checks). | local Postgres |
| `live_world.py` | Phase 4 RPCs through the real API incl. concurrent joins (38 checks). | `SBT` env var |
| `live_realtime.py` + `realtime_probe.mjs` | Private-channel authorisation, Presence and Broadcast on the real project (12 checks). Usage: `SBT=... python3 live_realtime.py realtime_probe.mjs 3` | `SBT`, Node 22+ with `NODE_USE_ENV_PROXY` if behind a proxy |
| `live_realtime.py` + `live_engine.mjs` | The real `WorldEngine` + Supabase adapters with 3 users: movement, emotes, forged packets, chat, reconnect, background, kick, second device, host leave (41 checks). **One machine, not multi-device.** | same |
| `debug_reopen*.mjs` | Diagnostic scripts that found the test-harness token issue (a client without a session re-resolves its Realtime token to the anon key). Kept as documentation. | same |
| `local_chat.py` + `shim_chat.sql` | Phase 5 chat/communities migrations (`20260601…`, `20260602…`, `20260603…`) on a throwaway **local** Postgres 16 (376 checks): RLS on every table, every RPC with its stable error codes, the role matrix, blocks, privacy, rate limits, invites (hash only), storage policies, Realtime `_emit` payloads, notification outbox, rollback and re-apply. Needs the shims in order: `shim.sql`, `shim_realtime.sql`, `shim_chat.sql`, then the Phase 2–4 migrations. | local Postgres (port 5544, db `t6`) |
| `live_chat.py` + `live_chat.mjs` + `live_chat_part2.mjs` | The app's **real** `SupabaseChatService`, `SupabaseAttachmentService`, `SupabaseRealtimeService` and `SupabaseCommunityService` against the real project with **four independent throwaway users** (own client and token each): DMs, groups, roles, invites, receipts and privacy, outsider/RLS attacks, private Broadcast (message, reaction, receipt, typing), reconnect catch-up, private-bucket files with signed URLs, communities, notifications, rate limit. The wrapper removes every conversation, community, file and user it made and switches auto-confirm back off. **One machine; not multi-device; no phone.** | `SBT` env var, Node 22+ |
| `live_client.py` + `client_live.mjs` | The app's **real** `Supabase*Service` classes against the real project (49 checks when run for Phase 3; since 2026-12-10 the 2D avatar, look, asset and thumbnail checks are replaced by 7 checks of the 3D avatar service — this version was not run yet). | `SBT` env var, Node 22+ |

`SBT` is a Supabase personal access token, read **only from the environment**. The scripts use it to switch
email auto-confirm on, create three throwaway users, and delete them (and switch auto-confirm back off) when done.
Use a token you will revoke afterwards. Run them against a project you own; never against production data.

Storage objects cannot be deleted with SQL (`storage.protect_delete`), so tests remove their own uploads through the Storage API.
