// Server configuration from environment (.env is loaded by the systemd unit).
import {readFileSync} from "node:fs";

const need = (k) => {
    const v = process.env[k];
    if (!v) throw new Error(`missing required env ${k}`);
    return v;
};

// Build version from the root package.json; a client on another version is turned away (VersionUtility.js).
// Null turns the gate off instead of breaking multiplayer, and index.js logs which mode it started in.
export const APP_VERSION = (() => {
    try {
        return JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8")).version || null;
    } catch {
        return null;
    }
})();

export const SUPABASE_URL = need("SUPABASE_URL");
export const SERVICE_ROLE_KEY = need("SUPABASE_SERVICE_ROLE_KEY");
export const PORT = parseInt(process.env.GD_PORT || "8790", 10);
// Advertised WebSocket endpoints, best-first. Clients try each in order.
export const WS_URLS = (process.env.GD_WS_URLS || `ws://127.0.0.1:${PORT}`).split(",").map((s) => s.trim());
// Seconds a disconnected human keeps their nation before the AI takes over.
export const RECONNECT_GRACE_S = parseInt(process.env.GD_RECONNECT_GRACE_S || "60", 10);
// Seconds a match may run with no human connected before it is closed, so an AI-only game can't hold a
// MAX_MATCHES slot forever. Must exceed RECONNECT_GRACE_S so a real reconnect is never cut off.
export const ABANDON_GRACE_S = parseInt(process.env.GD_ABANDON_GRACE_S || "120", 10);
// Most live matches this server runs at once; extra lobbies stay 'starting' until a slot frees.
export const MAX_MATCHES = parseInt(process.env.GD_MAX_MATCHES || "3", 10);
// Time between sim steps (50ms = 20Hz). The sim scales by dt (WorldTick.js), so this sets step size,
// not game speed.
export const TICK_MS = parseInt(process.env.GD_TICK_MS || "50", 10);
// Time between world snapshots; keep it >= TICK_MS. Each socket compresses its own copy, so size it to the
// host: 33 on a strong box, 200 on 1 vCPU. Slow sockets are skipped (SNAP_MAX_BUFFERED, MatchService.js).
export const SNAPSHOT_MS = parseInt(process.env.GD_SNAPSHOT_MS || "50", 10);
// Seconds an online match stays paused at the start so everyone loads in; then it runs at 1x for good
// (online play has no pause or speed control).
export const MATCH_START_PAUSE_S = parseInt(process.env.GD_MATCH_START_PAUSE_S || "30", 10);

// A match forms only once MIN_PLAYERS real players are queued (no bots fill in), up to MAX_PLAYERS.
// Each player takes a nation; the other warring nations are AI and the rest stay neutral, as in single player.
export const MIN_PLAYERS = parseInt(process.env.GD_MIN_PLAYERS || "2", 10);
// Most humans per match. It matches NEUTRAL.maxActive in GameConstants.js, since each human needs a warring
// slot. The env can lower it, never raise it.
export const HARD_MAX_PLAYERS = 12;
export const MAX_PLAYERS = Math.min(HARD_MAX_PLAYERS, parseInt(process.env.GD_MAX_PLAYERS || "12", 10));
// Once MIN_PLAYERS are queued, how long (ms from the oldest member's enqueued_at) to wait for more.
// It closes early if the group fills to MAX_PLAYERS.
export const MATCH_WINDOW_MS = parseInt(process.env.GD_MATCH_WINDOW_MS || "12000", 10);
// The lobby launches this long (ms) after it forms even if not everyone is ready; an unready player's
// nation runs as AI until they connect.
export const LOBBY_READY_TIMEOUT_MS = parseInt(process.env.GD_LOBBY_READY_TIMEOUT_MS || "45000", 10);
// A queued row is matched only if its owner checked in within this many ms (the client does every ~5s),
// so nobody is matched with a player who left. Keep it well above 5s; db-lobby deletes old rows later.
export const QUEUE_STALE_MS = parseInt(process.env.GD_QUEUE_STALE_MS || "20000", 10);
