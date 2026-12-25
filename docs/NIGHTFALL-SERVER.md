# NIGHTFALL game server

**The app plays on Cloudflare: `docs/GAMES-SERVER.md`** (same rules and hub, one object per room). This page describes the shared code and the Node server on Render, which stays as the way back.

**Since 2026-12-25 people meet in the app's shared game rooms** (invitations, lobby, quick match, chat, coins; migration `20270209000000_nightfall_rooms.sql`). The match room runs in mode `room`: only the people of that game room get in, with their login; computers fill the empty places (also of somebody who leaves); the referee asks this server how it ended. Test: `tools/nightfall/room-live.mjs`. The codes and the public lobby below serve apps that were not updated, and training.

NIGHTFALL plays on its own real-time server, not on Supabase: shooting needs a fixed 30 Hz simulation that decides every shot, hit,
plant and defuse, so the game runs as one small Node process with WebSockets (`server/nightfall/`). Supabase is only asked, optionally,
whether a player's session token is valid (the name then shows as verified).

The same process also runs the **arena** for Hava Hokeyi and Kafa Topu (`src/arena.ts`, `/arena`, `/arena/result`; `docs/ARENA.md`). The two parts share nothing but the process.

## What runs where

| Part | File | Notes |
| --- | --- | --- |
| Match rules and simulation | `src/features/games/games/nightfall/engine/room.ts` (+ `movement.ts`, `combat.ts`, `weapons.ts`, `economy.ts`, `map.ts`) | Pure TypeScript, no I/O. The same code runs on the server, in the tests and (movement only) on the phone for prediction. |
| Wire format and checks | `engine/protocol.ts` | Every client message is parsed and range-checked (`parseClientMsg`); anything else is dropped. Max message 4096 bytes. |
| Rooms, matchmaking, sockets | `server/nightfall/src/hub.ts` | Quick match (fullest open room of the asked team size, or a new one), private rooms with a 5-character code, rejoin tokens, a token bucket per socket (90 messages/s, burst 120; a socket with more than 20 bad messages is closed), slow-socket guard (1 MB send buffer). |
| Process | `server/nightfall/src/server.ts` | HTTP `GET /health` (200 "ok"), `GET /` or `/status` (JSON: rooms, players, matches, sockets, uptime), WebSocket at `/ws`. Logs stats every minute (ticks and slow ticks). |
| Build | `server/nightfall/package.json` | `npm ci && npm run build` → `dist/server.js` (esbuild bundle, needs only `ws`). Node 22. |
| Hosting | `render.yaml` (repository root) | Render Blueprint, free plan. |

### Solo rooms (training range, computer players)

`{t:'solo', mode:'bots'|'training', level, size}` (any time after `welcome`) makes the hub open a private room of that mode
(`Matchmaker.createSolo`); `{t:'level', level}` changes the bot difficulty in the lobby. Bots are room players without a socket: the room
drops every message addressed to them, they count as 0 in `playerCount`, and a room with no people is closed after 60 s (training: 3 s).
Bot thinking costs about 0.3 ms per tick for eight bots. The server builds the walk graph (~8 000 nodes) at start and logs
`walk graph: N nodes in X ms`. All additions to the protocol are optional fields (`mode`, `level`, `bot`), protocol version unchanged.

### Maps

`hello.maps` lists the maps the app has (missing = `['industrial']`, apps from before 2026-12-22). `quick`, `create` and `solo` take `map` (an id or `any`); `{t:'map', map}`
changes the map of a private or bot room: only from the first person in it, only in the lobby, only to a map everybody there has. A person whose app
lacks the room's map gets `err: version`. `lobby.room.map` and `match.map` say what is played. The walk graphs of all maps are built at start.

### Authority and anti-cheat (what the server enforces)

- The client sends only inputs (`[seq, moveX, moveZ, yaw, pitch, buttons, slot, renderTick]`) at 30 Hz. Position, speed, jumping, crouching,
  collisions, fire rate, ammo, reload time, spread, recoil, damage, armour, money, buying (money, buy zone, buy time, team), plant (inside a
  site, standing still, 3.2 s), defuse (range 1.6 m, 10 s or 5 s with kit), grenades, the bomb timer and every round result are computed on
  the server.
- Sending commands faster than 30 Hz gives no extra movement: each player earns one command per server tick (a small allowance lets a
  lagged player catch up, at most 4 per tick), the queue holds 12 at most and the rest is dropped (test `sending commands faster than 30 Hz…`).
- Shots use lag compensation limited to 300 ms (9 ticks): the target is rewound to the tick the shooter saw, never further.
- Players the client cannot see (walls, smoke) are not sent at all, so wallhacks have no data; the bomb carrier is hidden from defenders.
- Names are cleaned (2-16 characters), room codes checked, protocol version checked; reconnect only with the secret rejoin token from the
  server (90 s grace in a match).
- Not done (limitations): no aim-bot detection, no server-side input statistics, no account bans (a guest can come back under a new name),
  one process (no horizontal scaling; rooms live in memory and end when the process restarts).

## Deploying on Render (one time, about 5 minutes)

No secret or API key is needed: the two values in `render.yaml` (Supabase URL and the publishable key) are public by design.

1. Open https://render.com and sign up with **GitHub** (free plan, no card needed for a free web service).
2. Dashboard → **New** → **Blueprint**.
3. Connect the repository `aliq0330/socialhub-mobile` (give Render access to it when GitHub asks).
4. Render finds `render.yaml` and shows one service, `nightfall-server` (built from the `main` branch; every push to `main` redeploys it).
5. **Apply** / **Deploy Blueprint**. The first build takes 2-4 minutes. When it is "Live", the service page shows its address, for example
   `https://nightfall-server.onrender.com` (Render adds a suffix if the name is taken; the owner's service is `https://nightfall-server-73fm.onrender.com`).
6. Check it: open `https://<address>/health` (shows `ok`) and `https://<address>/status`.
7. The game's address is `wss://<address-without-https>/ws`. The app's default is `wss://nightfall-server-73fm.onrender.com/ws`
   (`client/settingsModel.ts`, `DEFAULT_SERVER_URL`). If Render gave another name, either tell Claude the address (the default is changed in
   code) or type it in the game: NIGHTFALL → Settings → Game server.

### Free-plan behaviour (honest limits)

- A free Render web service **sleeps after 15 minutes without traffic**; the first connection then waits while it starts (often 30-60 s).
  The menu says so while it connects. A paid instance (Starter) does not sleep.
- Free instances have 512 MB RAM and a shared CPU. Locally a full 4v4 match never had a slow tick (`slow=0` in the server log); how many
  rooms the free instance carries has **not been measured on Render**.
- Region: choose Frankfurt when Render asks (closest to Turkey); the Blueprint does not fix a region.
- Every deploy or restart ends the running matches (rooms are in memory).

## Running locally

```bash
npm --prefix server/nightfall ci
npm --prefix server/nightfall run build
PORT=8787 node server/nightfall/dist/server.js        # ws://127.0.0.1:8787/ws
```

In the app: NIGHTFALL → Settings → Game server → `ws://<computer's LAN IP>:8787/ws` (a phone cannot reach `127.0.0.1` of the computer).

## Live test with independent clients

`tools/nightfall/live-match.mjs` starts the built server and N separate client processes (`tools/nightfall/live-client.ts`), each with its
own WebSocket and only the public protocol. The clients walk the real map (navigation graph from `tools/nightfall/nav.ts`), buy, shoot, plant,
defuse, and one of them drops its connection and comes back. It prints each client's report and PASS/FAIL checks.

```bash
node tools/nightfall/live-match.mjs 8 4 25                                  # 8 players, 4v4, up to 25 minutes, local server
NF_MAP=bazaar NF_PORT=8788 node tools/nightfall/live-match.mjs 4 2 22           # another map, beside a first run
node tools/nightfall/live-match.mjs 8 4 25 wss://<address>/ws               # same against the Render server
```

These clients are test programs that play automatically. They prove the server, the protocol, reconnection and the numbers under load;
they are not people and they are not offered as opponents in the app (there are no bots in the game). Results: `docs/NIGHTFALL.md` §8.
