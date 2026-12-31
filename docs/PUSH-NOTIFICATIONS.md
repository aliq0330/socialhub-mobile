# Notifications on the phone (2026-12-29)

What stands in the app's own list (`notifications`) also appears on the locked phone. Off until the person turns it on: Settings → Notifications → "Phone notifications"; the phone's own question comes only then.

- **Client:** `src/features/notifications/phone/` (`expo-notifications`, loaded only when needed). Only in our own builds: Expo Go and the web hide the row.
- **Address:** `register_push_token` / `unregister_push_token`. Signing out forgets the address of this phone (at most 3 s, never holds up the sign-out).
- **What is sent:** the same switches as in the app decide; the text is short, in the person's language (one of the app's eleven; a phone whose server is older than `20270320000000_six_languages.sql` is told in English), from `messages.notifications.*` (`node tools/push/build-texts.mjs` writes `server-jobs/texts.ts` after a change of those texts). The content of a message is not sent.
- **A tap** opens the page of the notification (`notifications/domain/tapped.ts`: only known addresses).
- **Way:** our database → Edge Function `server-jobs` → Expo → Apple / Google. Named in the privacy text.

## What only the owner can do
1. **Android:** make a Firebase project (free), add the app `app.socialhub.mobile`, download `google-services.json`; upload the service account key for FCM V1 at expo.dev → project → Credentials. Neither file goes into the repository: `google-services.json` becomes a *file* variable of the EAS environment and `android.googleServicesFile` in the app config points to it.
2. **iPhone:** a paid Apple Developer account. `eas build` then makes the push key by itself when asked.
3. A new build: `expo-notifications` is native code, an update over the air cannot bring it.

**Not proven:** no notification has ever arrived on a phone. Tried are the SQL (48 checks), the function with a stand-in for Expo, and the types.
