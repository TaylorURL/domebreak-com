# DomeBreak

A real-time missile strategy game on the real world map, for macOS and Windows. The game and the
website live in this repo.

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
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Where things live

- `src/`: the game client. `electron/`: the desktop shell, with its updater in
  `electron/services/updates/UpdaterService.cjs`.
- `src/services/matches/`: online play. `MatchHostService.js` and `MatchWorkerService.js` run a match on
  the host player's computer, `PeerLinkService.js` links players, `GameClientService.js` plays it.
- `supabase/functions/`: the edge functions for accounts, lobbies, parties and friends.
  `db-lobby` also matches players, names the host, passes connection messages and saves results.
- `web/`: the domebreak.com site. It imports game code through the `@game` alias (`../src`).

## Rules that break things if changed

- The world is plain JSON and all randomness comes from the world's seeded stream, so a seed always
  plays out the same way. Never call `Math.random` in `src/models/`: draw from that stream. The one
  exception is `AttractGame.js`, which sets up the demo war behind the menu.
- Matches are peer to peer: one player's game runs the match and the others connect straight to it over
  WebRTC. There is no game server and no traffic relay, only public STUN servers, so two players behind
  strict (symmetric) NATs cannot connect.
- `lobbies.host` says who runs the match, and only `db-lobby` changes it, with guarded updates, so two
  players never both host. A host silent for 12 seconds, or one that leaves, is replaced by the first
  player to ask, who carries on from their last snapshot.
- Connection messages go through `db-lobby`, which names the sender. The host trusts that name, so never
  accept an identity from the link itself, and never send a player's token to another player.
- Host and players must be the exact same build, or the sims drift apart. The host refuses a hello from
  another version (`src/utils/versions/VersionUtility.js`).
- `src/services/matches/MatchCommandService.js` is a whitelist, and each command runs as the link's own
  nation. A player cannot act for another nation.
- Snapshots leave over the host's home upload. `src/models/matches/Snapshot.js` sends only changed cities
  and neutrals plus a rotating slice, and a link that cannot drain is skipped, never queued.
- Matches start paused on a countdown, then run locked at 1x.
- Chat goes through the host with capped length and a per-slot burst limit, and no history is kept.
- Matchmaking has no process: each waiting player's heartbeat to `db-lobby` runs a step of it.
- The country grid comes from `scripts/CountryGridService.mjs`. The sim and the AI read the same grid,
  so the AI keeps to the same borders as the player.
- Check AI tuning with `scripts/AISoakService.mjs`: it plays AI-only matches at fixed seeds and reports
  wars, alliances, survivors and step cost.
- The macOS build is ad-hoc signed, so the updater mounts the dmg, checks the bundle's seal and
  version, and swaps it in with `ditto`. Windows runs the NSIS installer silently.
- Unit icons come from game-icons.net (Lorc, Delapouite) under CC BY 3.0. Keep the credit in
  `LICENSE`.

## Release

- Vercel builds `web/` as the project root on a merge to `main`.
- Installers ship by hand with `scripts/build-dist.sh`, `scripts/ship-dist.sh` and
  `scripts/deploy-site.sh`. The PC skill `domebreak-release` runs them.
- A merge to `main` deploys each edge function that changed. `supabase/config.toml` holds each one's
  `verify_jwt`. Merge them before shipping the game build that calls them.
