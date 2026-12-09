# SocialHub: permanent rules

Rules that hold for every task and every session, human or Claude. `CLAUDE.md` says how to work, `PROJECT_PROGRESS.md` says where the
project stands, this file says what is never allowed or always required. If two files disagree, the stricter rule wins and the
disagreement is fixed in the same pull request.

## 0. Read before you start, update before you finish
1. **Every new task starts by reading `CLAUDE.md`, `RULES.md` and `PROJECT_PROGRESS.md`, all three, together.** Then check the current
   state (`git log`, open PRs, the "Devam eden işler" section) before changing anything.
2. **Every task ends by updating `PROJECT_PROGRESS.md` with the real results.** Update it at least when: a phase starts, a feature
   finishes, a migration is created, an architecture decision is made, a test result changes, a bug or technical debt is found, a PR
   is opened, a PR is merged, a task is stopped or blocked, a phase finishes.
3. Never delete old records in `PROJECT_PROGRESS.md`. Mark them superseded and keep the history.
4. Never mark something done that did not happen. Keep verified facts and guesses apart; anything unchecked is written as
   "Doğrulanması gerekiyor".
5. `CLAUDE.md`, `RULES.md` and `PROJECT_PROGRESS.md` live in the repository root and are committed. A change that removes or moves one is rejected.

## 1. Security
1. No secret in the app or in git: no `service_role` key, no personal access token, no password, no `.env` file. Only the public
   publishable (anon) key may appear.
2. Credentials go through the secure credential form (stored on the environment, injected by the proxy). Nobody pastes a secret into
   chat. A secret that was pasted anywhere is treated as exposed and revoked.
3. Row Level Security is on for every table in `public`. Authorisation lives in SQL/RLS, never only in the client.
4. Never guess Supabase information (ids, keys, schema). Read it from the project or ask.

## 2. Pull requests and deployment
1. Never merge a pull request without the owner's explicit approval for that PR. Open it, report, wait.
2. One Supabase project exists and it is production. Every migration ships with a rollback file and a verification script, and is
   checked against the real database before it is called applied.
3. Code reaches GitHub by `git push` + PR, the database by `supabase db push` (workflow after merge), the phone by `eas update`.
   Never claim one of them happened because another did.
4. A green check is not proof. Read the log when a result is surprising (the first pipeline was green while checking the wrong database).

## 3. Honesty about status
1. Use the status labels: `MOCK`, `UI_ONLY`, `BACKEND_CONNECTED`, `REALTIME_CONNECTED`, `MULTI_DEVICE_TESTED`, `DEVICE_TESTED`, `PRODUCTION_READY`.
2. Do not say something works on a phone unless it was run on a phone. A desktop-browser run is reported as exactly that.
3. Failing tests, skipped steps and known gaps are reported plainly, in the PR and in `PROJECT_PROGRESS.md`.
4. A phase is `COMPLETED` only when its tests, integrations and acceptance criteria were checked. `MERGED` only after the PR is on `main`.
5. Latencies measured through the sandbox proxy are not real latencies and are not quoted as such.

## 4. Code
1. TypeScript strict, `npx tsc --noEmit` clean, `npm test` green before a PR is opened.
2. `app/` route files are one-line re-exports; logic lives in `src/features/<module>`. Modules talk through their public API only.
3. Styles through `useStyles(createStyles)`; no raw hex colours in screens. Import alias `@/*` → `src/*`.
4. Pure engines use relative `.ts` imports, no enums, no parameter properties (so `node --test` runs them).
5. Native-capable packages are installed with `npx expo install`, never plain `npm install`.
6. User-visible text is written so it can be translated (Phase 5 adds Turkish and English); do not add new hard-coded copy that mixes languages.
7. Third-party assets are added only with their licence recorded next to them (see `assets/characters/THIRD_PARTY.md`).

## 5. Working with the owner
1. The owner works from an iPhone and tests in Expo Go through EAS Update. Replies to the owner are in Turkish.
2. A change that the owner should try on the phone is published to the `preview` update branch only after it is merged, and the report says what was and was not verified on a device.
