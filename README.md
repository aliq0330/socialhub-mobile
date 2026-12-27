# Catpa

(Until 2026-12-27 the app was called SocialHub; technical names keep `socialhub`.)

A modular social entertainment platform: posts, friends, chat, communities, events, games,
voice rooms, video calls, avatars and rewards. Built with **React Native + Expo (SDK 58)**,
**TypeScript (strict)**, **Expo Router**, **Supabase**, **Zustand** and **TanStack Query**.

> **Status: Phase 4 – realtime virtual world (preview).** Real rooms, presence, movement, emotes and chat run on
> Supabase Realtime, verified with **three test users in one Node process**. The world is **3D** and every player walks as
> the 3D avatar they made in the avatar creator (no 2D map since 2026-12-10), but **nothing was tested on a physical device** (3D only in a
> desktop browser) and **voice/video are not implemented**. See
> [`docs/PHASE-4-REALTIME-WORLD.md`](docs/PHASE-4-REALTIME-WORLD.md) for exactly what is and is not proven.
>
> Before that: Phase 3 – avatar creator and friends. Phase 2 (accounts and profiles) is the base; see
> [`docs/PHASE-3-AVATAR-SOCIAL.md`](docs/PHASE-3-AVATAR-SOCIAL.md). Avatars are drawn in **2D**; the 3D preview is
> **not available yet** and the app says so.
>
> Earlier: Phase 2 – authentication and profiles. The app runs in **Expo Go**. With a Supabase project
> configured, email accounts and profiles are real; without one it offers a clearly labelled **demo mode**
> with local sample data. Everything else (rooms, venues, chat…) is still mock, and real-time voice/video
> is not implemented. Screens say so wherever it matters.
>
> Virtual venues are **simulated in memory**: the rooms, participant counts and the people inside them
> are mock data and are labelled "Simulated" in the UI. No real multiplayer happens yet.

## What works today

- Five tabs: **Home, Explore, Create, Messages, Profile**
- Pushed screens: **Virtual places, Venue detail, Venue room, Events, Games, Communities, Voice rooms, Room details, Settings**
- A **Virtual Venue Engine** (`src/features/venues`): 9 built-in venue types (wedding registry office,
  courtroom, concert arena, cinema hall, nightclub, cafe, restaurant, park, stadium), rooms with
  capacity, join/leave, roles, permissions, moderation, presence, interactions and phases. Open it from
  Home → *Virtual places*. See below.
- A **3D avatar creator** (body, face, hair, clothes; mandatory on first sign-in; the 2D editor of Phase 3 was removed on 2026-12-10) and a **friends system** (search, requests, block, online status). Accounts needed for real data; demo mode uses labelled samples.
- Premium dark theme (plus a light-theme preview) driven by design tokens
- A **module registry**: modules can be enabled/disabled, declare dependencies, and gate their UI.
  Try it in *Settings → Modules*.
- Loading, empty and error states on every data-driven section
- Supabase client, prepared but optional

## Virtual venues

Events are modelled as **shared virtual places** you enter with your avatar. Every place is a
*venue definition* (pure data) run by one shared engine, so adding a venue means adding a manifest,
not a screen.

- **Try it:** Home → *Virtual places* → pick a place → *Quick join* (or *Create a room*). Inside you can
  move between areas, use interactions, change role (if allowed), advance the session state as host,
  lock/close the room and leave.
- **What is simulated:** all rooms, counts and other participants (flagged `simulated`). State lives in memory
  and resets when the app restarts.
- **What is not built:** real multiplayer (needs Supabase Realtime), live voice/video, 3D scenes, and
  sending chat messages. Each has a typed port in the engine so it can be added without touching screens.
- **Docs:** engine design in [ARCHITECTURE.md](ARCHITECTURE.md#virtual-venue-engine), how to add a venue in
  [MODULES.md](MODULES.md#adding-a-custom-venue).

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
client if it detects one). See [docs/SUPABASE-SETUP.md](docs/SUPABASE-SETUP.md) and
[docs/PHASE-2-AUTH-PROFILES.md](docs/PHASE-2-AUTH-PROFILES.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the Expo dev server |
| `npm run ios` / `npm run android` | Start and open on a simulator/emulator |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Unit tests for the module registry and the venue engine (Node's built-in test runner, no extra dependencies) |
| `npm run doctor` | `expo-doctor` project diagnostics |

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): layers, rules, theming, data flow
- [MODULES.md](MODULES.md): module system, manifests, registry API, the 15 modules
- [DEVELOPMENT.md](DEVELOPMENT.md): workflow, conventions, **how to add a new feature module**
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): merge → Supabase migrations → Expo update pipeline (GitHub Actions) and its one-time setup
- [CLAUDE.md](CLAUDE.md): context for Claude Code sessions (public project facts, rules, how things are deployed)
