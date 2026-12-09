# Verification scripts

These are **test tools**, not app code. Nothing here ships in the app and nothing here holds a secret.

| Script | What it checks | Needs |
| --- | --- | --- |
| `local_rls.py` + `shim.sql` | Every Phase 3 RLS policy, grant, function and trigger against a throwaway **local** Postgres (81 checks). `shim.sql` provides the few Supabase objects (`auth.uid()`, roles, storage tables) Postgres lacks. | `psql` and a local Postgres on port 5544 (see the script header) |
| `live_rls.py` | Phase 2 policies through the real REST API (58 checks). | `SBT` env var |
| `live_p3.py` | Phase 3 policies, RPC functions and storage through the real API (58 checks). | `SBT` env var |
| `local_language.py` | Phase 5 `language_chosen_at` migration + rollback on a throwaway **local** Postgres (20 checks): column added nullable, existing rows unchanged, owner read/write/clear, other users and anon blocked, language tag pattern, identity column still read-only, rollback removes only the new column, re-apply works. **Not run against production.** | local Postgres (port 5544, db `t5`) |
| `local_world.py` + `shim_realtime.sql` | Phase 4 world migration on a throwaway local Postgres: RLS, RPCs, lease/sweep, host handover, races (109 checks). | local Postgres |
| `live_world.py` | Phase 4 RPCs through the real API incl. concurrent joins (38 checks). | `SBT` env var |
| `live_realtime.py` + `realtime_probe.mjs` | Private-channel authorisation, Presence and Broadcast on the real project (12 checks). Usage: `SBT=... python3 live_realtime.py realtime_probe.mjs 3` | `SBT`, Node 22+ with `NODE_USE_ENV_PROXY` if behind a proxy |
| `live_realtime.py` + `live_engine.mjs` | The real `WorldEngine` + Supabase adapters with 3 users: movement, emotes, forged packets, chat, reconnect, background, kick, second device, host leave (41 checks). **One machine, not multi-device.** | same |
| `debug_reopen*.mjs` | Diagnostic scripts that found the test-harness token issue (a client without a session re-resolves its Realtime token to the anon key). Kept as documentation. | same |
| `live_client.py` + `client_live.mjs` | The app's **real** `Supabase*Service` classes against the real project (49 checks). | `SBT` env var, Node 22+ |

`SBT` is a Supabase personal access token, read **only from the environment**. The scripts use it to switch
email auto-confirm on, create three throwaway users, and delete them (and switch auto-confirm back off) when done.
Use a token you will revoke afterwards. Run them against a project you own; never against production data.

Storage objects cannot be deleted with SQL (`storage.protect_delete`), so tests remove their own uploads through the Storage API.
