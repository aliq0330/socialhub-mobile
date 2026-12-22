# Android APK for testers

For friends who test on Android without Expo Go. The APK is made by **EAS Build** (Expo's servers), profile `preview` in `eas.json`.

## Make a new one
```bash
EXPO_TOKEN=dummy npx eas-cli build --platform android --profile preview --non-interactive --no-wait
```
The build page and the APK link are on expo.dev → project `socialhub` → Builds. The page asks nobody to sign in to install; Expo's free plan deletes
the file after about two weeks and has a monthly build limit, so make one only when it is needed (see below).

## What is in it
- Package `app.socialhub.mobile`, update channel `preview`, the EAS `preview` variables: it talks to the **production** Supabase project, so testers
  use real accounts and real data.
- Only phone processors (`arm64-v8a`, `armeabi-v7a`); it does not run on an x86 emulator.
- Signed with the keystore stored in the Expo account (made on 2026-12-22, not in the repository). Losing or replacing it means every tester must
  uninstall the app before installing a newer APK.

## When testers need a new APK
| Change | What they do |
| --- | --- |
| Screens, games, texts, pictures (JavaScript and assets) | nothing: `deploy.yml` publishes to `preview` and `expo-updates` downloads it at the next start; it is shown at the start after that |
| A new or upgraded native package, an Expo SDK upgrade, a change in `app.json` (icon, permissions, plugins) | a new APK |

For the second row **raise `expo.version` in `app.json` in the same PR** (RULES.md F.6). The runtime version is the app version: without a new
number, installed APKs download JavaScript that calls native code they do not have, and close.

## Native texts
`locales/*.json` texts must be inside `ios` or `android`. At the top level they reach both platforms and Android's release check stops the build
(first build, 2026-12-22); `src/core/__tests__/nativeLocales.test.ts` guards it.
