# Release checklist

For every release (EAS Update to the owner's phone) and, later, for store submissions. Tick each line or write why it does not apply.
Nothing here is done automatically by Claude: merges and store submissions need the owner's explicit approval.

## A. Every release (EAS Update)
- [ ] PR reviewed and approved by the owner; CI green (`check`, `database`, `export`).
- [ ] `PROJECT_PROGRESS.md` updated with real results; new features labelled honestly (UI_ONLY / MOCK / BACKEND_CONNECTED / ...).
- [ ] New migrations have a rollback and a verification script; the database job of `deploy.yml` succeeded; post-deploy SQL checks run
      (`docs/PRODUCTION_DEPLOYMENT.md` §3).
- [ ] New Edge Functions deployed (`deploy.yml` → functions).
- [ ] `eas update` published to `preview`; the owner opened it on the phone.
- [ ] If `expo.version` changed: phones on the old runtime stop receiving updates; announce it.

## B. Before the first store submission
Identity and versions
- [ ] Bundle id / package `app.socialhub.mobile` confirmed as final (it cannot change after the first upload).
- [ ] `expo.version` set to the public version; `ios.buildNumber` / `android.versionCode` raised per build (`autoIncrement` in `eas.json`).
- [ ] App name, icon (`assets/icon.png`), adaptive icon and splash checked on both platforms.

Accounts and builds (owner)
- [ ] Apple Developer Program and Google Play Console accounts; credentials stored in EAS, never in the repository.
- [ ] `npx eas-cli build --profile production --platform ios|android`; install on a real phone; smoke test (TESTING_GUIDE §5).
- [ ] Decide whether the production build uses a `production` update channel (eas.json) and publish updates there.

Privacy and policy
- [ ] Terms of use (`/terms`) and privacy text (`/privacy-text`) are public pages of the app (2026-12-28), a draft: the operator's name and a contact address are missing, no lawyer has read them.
- [ ] Texts, addresses, data forms and age answers: ready to copy in `docs/STORE.md`; the owner fills what is marked ⟨…⟩ (operator, contact, support address, reviewer's account).
- [ ] App Store privacy "nutrition label" and Google Play Data safety form, from `docs/ANALYTICS_SPECIFICATION.md` (analytics and crash
      data not linked to the user; account data and user content linked; no tracking).
- [ ] Account deletion: in the app (Settings → Privacy → Delete account, server-side, done). Google Play also asks for a **web** link where
      people can delete it without the app: the web app's `/delete-account`; try it once.
- [ ] Age rating questionnaires (user-generated content, chat, user reports and blocking exist: Phase 9).
- [ ] User-generated content requirements (Apple 1.2): report, block, mute, staff review queue (Phase 9) — check the staff panel is
      staffed (first admin added).
- [ ] Export compliance: `ITSAppUsesNonExemptEncryption = false` (standard HTTPS only).
- [ ] Permission texts: photo library (`expo-image-picker` plugin text in app.json); microphone, camera and location likewise, Turkish in `locales/tr.json`.
- [ ] Google Play **photo and video permissions declaration**: the chat's attachment panel reads the newest photos (`READ_MEDIA_IMAGES` / `READ_MEDIA_VIDEO` through
      `expo-media-library`). Play allows this only for apps whose core use needs it; if it is refused, remove the plugin: the panel then works without the grid.
- [ ] Notifications on phones: Firebase file and Apple key (`docs/PUSH-NOTIFICATIONS.md`).
- [ ] Third-party licences: `assets/avatars/THIRD_PARTY.md`, `assets/characters/THIRD_PARTY.md`.

Backend
- [ ] Supabase plan: the Free plan pauses inactive projects and has quotas; decide on Pro before a public launch.
- [ ] Auth settings: e-mail templates, redirect URLs for the store app scheme `socialhub://`, leaked-password protection.
- [ ] Retention jobs scheduled (`docs/PRODUCTION_DEPLOYMENT.md` §4.3).
- [ ] At least one platform admin and one moderator.

## C. After release
- [ ] Watch `admin_client_errors` and `admin_analytics_summary` (staff, SQL or a future staff screen) for the first days.
- [ ] Record device results in PROJECT_PROGRESS.md.
