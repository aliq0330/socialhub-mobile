# Verification scripts

These are **test tools**, not app code. Nothing here ships in the app and nothing here holds a secret.

| Script | What it checks | Needs |
| --- | --- | --- |
| `local_rls.py` + `shim.sql` | Every Phase 3 RLS policy, grant, function and trigger against a throwaway **local** Postgres (81 checks). `shim.sql` provides the few Supabase objects (`auth.uid()`, roles, storage tables) Postgres lacks. | `psql` and a local Postgres on port 5544 (see the script header) |
| `live_rls.py` | Phase 2 policies through the real REST API (58 checks). | `SBT` env var |
| `live_p3.py` | Phase 3 policies, RPC functions and storage through the real API (58 checks). | `SBT` env var |
| `live_client.py` + `client_live.mjs` | The app's **real** `Supabase*Service` classes against the real project (49 checks). | `SBT` env var, Node 22+ |

`SBT` is a Supabase personal access token, read **only from the environment**. The scripts use it to switch
email auto-confirm on, create three throwaway users, and delete them (and switch auto-confirm back off) when done.
Use a token you will revoke afterwards. Run them against a project you own; never against production data.

Storage objects cannot be deleted with SQL (`storage.protect_delete`), so tests remove their own uploads through the Storage API.
