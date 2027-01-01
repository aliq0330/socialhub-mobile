# Catpa

(Until 2026-12-27 the app was called SocialHub; technical names keep `socialhub`.)

A modular social entertainment platform: posts, friends, chat, communities, events, games,
voice chat, avatars, 3D venues and homes, and rewards. Built with **React Native + Expo (SDK 58)**,
**TypeScript (strict)**, **Expo Router**, **Supabase**, **Zustand** and **TanStack Query**.

> **Status (2026-12-28): a working preview, not a store release.** With an account, everything below runs on real servers
> (Supabase in Frankfurt and Cloudflare Workers). Every merge to `main` deploys the database, the servers, the Expo Go bundle and the web version.
> **Not proven yet:** no systematic test on a phone, no room with more than three real users on the live servers, no store build. **Video calls do not exist.**
> The full list is in [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

## What works today

"Real" means: it uses the live servers for a signed-in account. It does not mean that it was tested on a phone.

| Area | State |
| --- | --- |
| Accounts, profiles, friends | Real |
| Posts, comments, likes, hashtags | Real (`docs/SOCIAL-POSTS.md`) |
| Direct messages, groups, communities | Real, with clearing, deleting and marking a chat as unread for oneself; no push notifications (`docs/CHAT-ARCHITECTURE.md`) |
| Events | Real (`docs/PHASE-6-EVENTS.md`) |
| Profile page with photo, frame and avatar; two people on one profile | Real, with a request and an answer; not seen on a phone (`docs/PROFILE-PAIRS.md`) |
| 3D avatar creator | Real; two bodies, faces, clothes (`docs/AVATAR-CREATOR.md`) |
| 3D venues (café, arcade, night club, cinema, wedding hall) | Real rooms opened and run by people, talking seats, spectators; the café has a barista who brings orders to the table, music, and light by day, at sunset and in the evening; the night club has a bartender, a house DJ who gives the decks to a player, a doorman, lights on the beat and muffled sound away from the floor (`docs/PLACES.md`) |
| World map, plots, homes, visits | Real (`docs/WORLD-MAP.md`, `docs/HOMES.md`) |
| Games: cards, boards, word, party, physics, races and real-time team games | Real, judged by servers (`docs/GAME-REFEREE.md`, `docs/TABLE-SERVER.md`, `docs/GAMES-SERVER.md`) |
| XP, coins, stores, the bag (Çantam), missions, chips | Real, booked only on the server (`docs/PHASE-8-ECONOMY.md`, `docs/GAME-STORE.md`) |
| Game statistics: every match of every game in one list, numbers per game (KD, goals, catches …), quick matches apart from matches with friends, who may see them | Real; not seen on a phone (`docs/GAME-STATS.md`) |
| Voice chat in games, venues and groups | Server live. Works on the web and in our own builds, **not in Expo Go**; not yet heard on a phone (`docs/VOICE.md`) |
| Button on every screen that reports a problem with a marked picture | Real; not seen on a phone (`docs/BUG-REPORTS.md`) |
| Reports, moderation, staff panel, account deletion | Real (`docs/PHASE-9-TRUST-SAFETY.md`) |
| Turkish, English, Spanish, Brazilian Portuguese, French, Russian, Arabic (right to left), Hindi, Indonesian, Vietnamese, Thai | Complete (word lists and questions of the word games: Turkish and English), checked by `npm run i18n:check` |
| Video calls, push notifications | **Not built** |

**Demo mode:** without a Supabase project, or without an account, the app shows local sample data and bots. It is labelled as demo and never mixed with real data.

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
| `npm test` | All unit, engine, service and contract tests (Node's built-in test runner) |
| `npm run lint` | ESLint. Install the server packages first (`npm ci --prefix server/voice`), or one import is reported as unresolved |
| `npm run doctor` | `expo-doctor` project diagnostics |

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): layers, rules, theming, data flow
- [MODULES.md](MODULES.md): module system, manifests, registry API, the modules
- [DEVELOPMENT.md](DEVELOPMENT.md): workflow, conventions, **how to add a new feature module**
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): merge → Supabase migrations → Expo update pipeline (GitHub Actions) and its one-time setup
- [docs/MATCH-TALK.md](docs/MATCH-TALK.md): scoreboards, written chat, person cards and rows of gifts during a match
- [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md): what is not built or not verified
- [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md): state and history of the project (Turkish); [RULES.md](RULES.md): permanent rules
- [CLAUDE.md](CLAUDE.md): context for Claude Code sessions (public project facts, rules, how things are deployed)
