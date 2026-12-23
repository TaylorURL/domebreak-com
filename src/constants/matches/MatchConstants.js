// Timing and size limits for an online match. One player's game runs it for everyone (MatchWorkerService.js).
// How often and how long db-lobby waits on that player is in supabase/functions/db-lobby/matchmaking.ts.

// Time between sim steps (50ms = 20Hz). The sim scales by dt (WorldTick.js), so this sets step size,
// not game speed.
export const TICK_MS = 50;
// Time between world snapshots. Each one goes to every player over the host's own upload, so this is what
// a match costs the host's connection.
export const SNAPSHOT_MS = 200;
// Seconds an online match stays paused at the start so everyone loads in; then it runs at 1x for good
// (online play has no pause or speed control).
export const MATCH_START_PAUSE_S = 30;
// Seconds a disconnected human keeps their nation before the AI takes over.
export const RECONNECT_GRACE_S = 60;
// Seconds a match may run with too few humans connected before it is closed. Must exceed RECONNECT_GRACE_S
// so a real reconnect is never cut off.
export const ABANDON_GRACE_S = 120;
// Most humans per match. It matches NEUTRAL.maxActive in GameConstants.js, since each human needs a warring
// slot, and MAX_PLAYERS in db-lobby.
export const HARD_MAX_PLAYERS = 12;
// The host tells db-lobby it is still running the match this often.
export const HOST_BEAT_MS = 5000;
// A host that db-lobby has not heard from for this long can be replaced. Same as HOST_STALE_MS in db-lobby.
export const HOST_STALE_MS = 12_000;
// Longest chat line. The input stops there and the host cuts there.
export const CHAT_MAX_LEN = 240;
