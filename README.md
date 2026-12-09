# SocialHub

A modular social entertainment platform: posts, friends, chat, communities, events, games,
voice rooms, video calls, avatars and rewards. Built with **React Native + Expo (SDK 58)**,
**TypeScript (strict)**, **Expo Router**, **Supabase**, **Zustand** and **TanStack Query**.

> **Status: Phase 1 – project foundation.** The app runs in **Expo Go** with local **demo data**.
> No backend is connected, nothing is persisted server-side, and real-time voice/video is not
> implemented. Screens say so wherever it matters.

## What works today

- Five tabs: **Home, Explore, Create, Messages, Profile**
- Pushed screens: **Events, Games, Communities, Voice rooms, Room details, Settings**
- Premium dark theme (plus a light-theme preview) driven by design tokens
- A **module registry**: modules can be enabled/disabled, declare dependencies, and gate their UI.
  Try it in *Settings → Modules*.
- Loading, empty and error states on every data-driven section
- Supabase client, prepared but optional

## Run it on your iPhone with Expo Go

1. Install **Expo Go** from the App Store and make sure it is up to date. This project uses
   **Expo SDK 58**; Expo Go must support that SDK (if it reports an incompatible version, update Expo Go).
2. On your computer (Node.js 20+ and npm):

   ```bash
   npm install
   npx expo start
   ```

3. Scan the QR code with the iPhone **Camera** app and open it in Expo Go.
   Phone and computer must be on the same Wi-Fi. If your network blocks local traffic, use a tunnel:

   ```bash
   npx expo start --tunnel
   ```

No `.env` file is needed for the demo.

## Optional: connect Supabase

```bash
cp .env.example .env
# fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start --clear
```

Use **only** the public anon/publishable key. `EXPO_PUBLIC_*` values are bundled into the app and
readable by anyone. The service-role key must never be used here (the app refuses to start the
client if it detects one). See [supabase/README.md](supabase/README.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the Expo dev server |
| `npm run ios` / `npm run android` | Start and open on a simulator/emulator |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Unit tests for the module registry (Node's built-in test runner, no extra dependencies) |
| `npm run doctor` | `expo-doctor` project diagnostics |

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): layers, rules, theming, data flow
- [MODULES.md](MODULES.md): module system, manifests, registry API, the 13 modules
- [DEVELOPMENT.md](DEVELOPMENT.md): workflow, conventions, **how to add a new feature module**
