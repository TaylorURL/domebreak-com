# DomeBreak

A real-time missile strategy game on the real world map, for macOS and Windows. The game, the match
server and the website live in this repo.

## Commands

Use Node 22.

```bash
npm install
npm run dev                  # the game in the browser at http://localhost:5173
npm test
npm run build                # production build in dist/
npm run electron             # desktop app against the build
npm run electron:build:mac   # macOS .dmg, Apple Silicon and Intel
npm run electron:build:win   # Windows installer
```

Single-player needs no setup. For accounts and multiplayer, copy `.env.example` to `.env` and set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The match server is its own package: `cd server`,
`npm install`, `npm start`. It needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; the `GD_*`
settings override the defaults in `server/constants/servers/ServerConfig.js`.

## Where things live

- `src/`: the game client. `electron/`: the desktop shell; `electron/updater.cjs` is the updater.
- `server/`: the match server. It imports the game's own engine from `src/`.
- `supabase/functions/`: the edge functions for accounts, lobbies, parties and friends.
- `web/`: the domebreak.com site. It imports game code through the `@game` alias (`../src`).

## Rules that break things if changed

- The world is plain JSON and all randomness comes from the world's seeded stream, so a seed always
  plays out the same way. Never call `Math.random` in `src/models/`: draw from that stream.
- Client and server must be the exact same build, or the two sims drift apart. The server refuses a
  hello from another version (`src/utils/versions/VersionUtility.js`).
- `server/services/matches/MatchCommandService.js` is a whitelist, and each command runs as the
  socket's own nation. A client cannot act for another nation.
- A socket that cannot drain a snapshot is skipped until its buffer clears, never queued: queued
  snapshots run the server out of memory.
- Matches start paused on a countdown, then run locked at 1x.
- Chat is relayed with capped length and a per-slot burst limit, and no history is kept.
- The matchmaker claims a lobby with an update guarded on its status, so two servers cannot both win
  it.
- The country grid comes from `scripts/gen-country-grid.mjs`. The sim and the AI read the same grid,
  so the AI keeps to the same borders as the player.
- Check AI tuning with `scripts/ai-soak.mjs`: it plays AI-only matches at fixed seeds and reports
  wars, alliances, survivors and step cost.
- The macOS build is ad-hoc signed, so the updater mounts the dmg, checks the bundle's seal and
  version, and swaps it in with `ditto`. Windows runs the NSIS installer silently.
- Unit icons come from game-icons.net (Lorc, Delapouite) under CC BY 3.0. Keep the credit in
  `LICENSE.md`.

## Release

- A merge to `main` deploys only `web/`: Vercel builds `web/` as the project root.
- Installers and the match server ship by hand with `scripts/build-dist.sh`, `scripts/ship-dist.sh`,
  `scripts/deploy-server.sh` and `scripts/deploy-site.sh`. The PC skill `domebreak-release` runs them.
- The server deploy copies `dist`, `server`, `src`, `public/data` and `package.json`, so server code
  may import from `src/`.
