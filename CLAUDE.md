# SocialHub: notes for Claude Code sessions

Read this first in a new session. It holds everything a session needs that is NOT a secret. Never write a token,
password, `service_role` key or `.env` file into the repository or into this file.

## Mandatory first step (owner's rule)
Her yeni görevden önce CLAUDE.md, RULES.md ve PROJECT_PROGRESS.md dosyalarını oku. Göreve başlamadan önce mevcut proje durumunu ve açık işleri kontrol et. Her görev sonunda PROJECT_PROGRESS.md dosyasını gerçek sonuçlara göre güncelle.

The three files live in the repository root and are read **together**: `CLAUDE.md` (how to work), `RULES.md` (permanent rules, including the duty to
update the progress file), `PROJECT_PROGRESS.md` (history, current state, open work). Update the progress file after a PR is opened and again after it is merged.

## What this is
Expo SDK 58 / React Native 0.88 / React 19 / TypeScript (strict) / Expo Router / Supabase / TanStack Query / zustand.
The owner works only from an iPhone: changes are tested in **Expo Go** through **EAS Update**. Reply to the owner in Turkish.
Architecture: `ARCHITECTURE.md`, `MODULES.md`, `DEVELOPMENT.md`, phase docs in `docs/`.

## Public project facts (safe to keep here)
- Supabase project ref `pdpbrxwvgbejshnalryq`, URL `https://pdpbrxwvgbejshnalryq.supabase.co`, region ap-southeast-1, **free plan**.
- The publishable key (`sb_publishable_...`) is public by design and already appears in `supabase/verification/*`. The app reads
  `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`; for EAS they live in the EAS `preview` environment.
- GitHub: `aliq0330/socialhub-mobile`. Expo owner `social-hub-aliq`, EAS project `33d02c5d-04f4-41ae-8c85-60df758b6688`, update channel/branch `preview`.
- There is ONE Supabase project and it is production. There is no staging database.

## Rules the owner set
1. **Never merge a pull request without the owner's explicit approval.** Open the PR, report, wait.
2. **Never put secrets in the app or the repo.** No `service_role` key, no personal access token, no env files in git. If a key is needed, use
   the secure credential form (it is stored on the cloud environment and injected by the proxy); never ask the owner to paste a secret into chat.
3. **Do not guess missing Supabase information.** Ask, or read it from the project.
4. **Be honest.** Label what is MOCK / UI_ONLY / BACKEND_CONNECTED / REALTIME_CONNECTED / MULTI_DEVICE_TESTED / DEVICE_TESTED / PRODUCTION_READY. Do not claim
   something works on a phone unless it was run on a phone. Report failing tests and skipped steps plainly.
5. Follow the commit and PR attribution lines given in the session instructions.

## Commands
```bash
npm ci                    # install
npx tsc --noEmit          # typecheck (must be clean)
npm test                  # node --test "src/**/*.test.ts" (pure-TS engines use relative .ts imports, no enums or parameter properties)
npx expo install <pkg>    # install native-capable packages (never plain npm install)
```
`npx expo-doctor` reports `react-native 0.88.1 vs 0.88.2`: pre-existing, not caused by feature work.

## How things reach Supabase, GitHub and the phone (three separate paths)
| What | How | Automatic? |
| --- | --- | --- |
| Code to GitHub | `git push` of a branch + PR | no |
| Database (SQL in `supabase/migrations/`) | `supabase db push` via `.github/workflows/deploy.yml` after a merge to `main` | yes, once the one-time setup in `docs/DEPLOYMENT.md` is done. Until then: apply by hand (see below) |
| App bundle to Expo Go | `eas update` to branch `preview`, same workflow | yes, after the same setup |

Manual fallbacks (needs the credentials on the environment, never in the repo):
- SQL: `POST https://api.supabase.com/v1/projects/pdpbrxwvgbejshnalryq/database/query` with `Authorization: Bearer $SBT`
  (the token is injected by the proxy: call with `SBT=proxy-injected`). Migrations applied this way are NOT recorded in Supabase's migration history.
- App: `EXPO_TOKEN=dummy npx eas-cli update --branch preview --environment preview --message "..." --non-interactive`, then
  `git checkout package.json package-lock.json` (eas-cli re-adds `expo-updates` to them).
- Every migration comes with a rollback file and is verified with the scripts in `supabase/verification/` (see its README).

## Phases
1, 1.1 shell + venue engine (mock), 2 accounts/profiles, 3 avatar + friends (merged); 4 realtime world (`world` module: engine, Supabase adapters,
3D + 2D views). Check `git log` and open PRs for the current state; `docs/PHASE-*.md` say exactly what is and is not proven.
Known unverified areas as of Phase 4: no physical-device run, no room with more than 3 real users, Supabase plan quotas, 3D performance, voice/video (interface only).

## Conventions that bite
- `app/` route files are one-line re-exports; logic lives in `src/features/<module>`.
- Styles via `useStyles(createStyles)`, no raw hex in screens. Import alias `@/*` -> `src/*`.
- Supabase realtime test lesson: a client without a session re-resolves its token to the anon key on channel re-join; pass `accessToken` in test harnesses.
- Sandbox network latencies include the agent proxy and must not be quoted as real latency.
