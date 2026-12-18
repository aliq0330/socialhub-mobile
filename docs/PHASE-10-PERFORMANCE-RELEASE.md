# Phase 10: performance, analytics and release

Branch `phase-10-performance-analytics-release`, built on Phase 9 (`phase-9-trust-safety-moderation`). Merge Phase 9 first.

| Area | What was built | Where | Status |
| --- | --- | --- | --- |
| Account deletion | in-app screen → `account-delete` Edge Function (service role on Supabase only) → database steps, Storage cleanup, Auth deletion, outcome record | `src/features/account/screens/DeleteAccountScreen.tsx`, `supabase/functions/account-delete`, migration `20261220000000` | `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, handler tested with a fake Supabase |
| Offline / network | connection state machine, health probe with backoff, TanStack `onlineManager`, offline notice, transient-only retries | `src/core/network`, `src/services/queryClient.ts` | `CODE_COMPLETE`; offline notice seen in the web build (Chromium) |
| Analytics | typed allowlist (same list in the database), batching, opt-out that forgets and rotates the install id, screen views as route patterns | `src/core/analytics`, `src/services/telemetry.ts`, migration | `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED` |
| Error monitoring | the existing `reportError` seam now has a sink: batched, scrubbed twice, to the project's own Supabase | `src/services/telemetry.ts`, migration | `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED` |
| Environments | `EXPO_PUBLIC_APP_ENV`, start-up validation shown in Settings → About, `eas.json` profiles, build numbers | `src/core/config/appEnv.ts`, `release.ts`, `eas.json`, `app.json` | `CODE_COMPLETE`; `eas.json` parsed by `eas-cli config` |
| 3D quality | LOW / MEDIUM / HIGH + Automatic step-down; Settings → 3D graphics | `src/features/world/rendering/three/quality.ts` | `CODE_COMPLETE`, unit-tested; not on a phone |
| Database performance | 26 foreign-key indexes (77 → 51 unindexed, the rest deliberate) | migration | `LOCAL_SQL_VERIFIED` |
| CI | lint (ESLint, new), translations, migration check, throwaway-Postgres verification, iOS/Android export, expo-doctor (informational) | `.github/workflows/ci.yml`, `tools/check-migrations.mjs`, `eslint.config.js` | runs first on the Phase 10 PR |

Documents: `PERFORMANCE_REPORT.md`, `ANALYTICS_SPECIFICATION.md`, `ENVIRONMENT_SETUP.md`, `SECURITY_HARDENING.md`, `PRODUCTION_DEPLOYMENT.md`,
`RELEASE_CHECKLIST.md`, `TESTING_GUIDE.md`, `KNOWN_LIMITATIONS.md` (all in `docs/`).

Phase 9 fix found during Phase 10: deleting an account that appears in the immutable moderation history failed (the `on delete set null`
hit the immutability trigger). Fixed on the Phase 9 branch; the trigger now allows only nulling the person/report links.
