// Play joins `matchmaking_queue` and db-lobby forms the lobby and names one player its host. A client can change
// only its own seat and the shared rules; the host also starts the match and keeps it marked alive.
import {supabase} from "../supabase/SupabaseService.js";
import {createEdgeInvoker, currentUserId, readRow, watchRows} from "../supabase/DatabaseService.js";

const invoke = createEdgeInvoker("db-lobby");
// The host's calls retry, since one lost call would cost the match its record or its handover.
const invokeRetry = createEdgeInvoker("db-lobby", {retries: 1});

// Enroll the caller as a 'waiting' matchmaking_queue row. Idempotent server-side.
export const quickMatch = (iso) => invoke({action: "quick_match", v: __APP_VERSION__, ...(iso ? {iso} : {})});
// Delete the caller's 'waiting' row. Safe no-op if already matched / not queued.
export const cancelMatch = () => invoke({action: "cancel"});
// Liveness ping while searching — refreshes the caller's 'waiting' row so the
// row isn't swept as an offline ghost, and lets db-lobby group the waiting players. FIFO place is kept.
export const heartbeatQueue = () => invoke({action: "heartbeat_queue"});

export const leaveLobby = () => invoke({action: "leave"});
export const setLobbyIso = (iso) => invoke({action: "set_iso", iso});
export const setReady = (ready) => invoke({action: "ready", ready});
// Shared match rules for this lobby. Any seated member may propose a change;
// the last write wins so the panel behaves like a live shared config.
export const setLobbyRules = (rules) => invoke({action: "set_rules", rules});

// While in the war room: launches the match when everyone is ready or time is up, and moves on to another host
// when the first one does not start it.
export const lobbyBeat = () => invoke({action: "lobby_beat"});

// Match hosting. host_beat and take_over answer {host, status}, the lobby as it now stands.
export const claimMatch = (lobbyId, matchId) =>
    invokeRetry({action: "claim_match", lobby_id: lobbyId, match_id: matchId});
export const hostBeat = (lobbyId) => invoke({action: "host_beat", lobby_id: lobbyId});
// Makes the caller host if the current one has left or gone quiet; otherwise only reports who hosts.
export const takeOverMatch = (lobbyId) => invoke({action: "take_over", lobby_id: lobbyId});
export const releaseMatch = (lobbyId) => invokeRetry({action: "release_match", lobby_id: lobbyId});
export const finishMatch = (lobbyId, rows) => invokeRetry({action: "finish_match", lobby_id: lobbyId, rows});

// The caller's private channel name for connection messages, and a message to another player's.
export const fetchInbox = (lobbyId) => invoke({action: "inbox", lobby_id: lobbyId});
export const sendSignal = (lobbyId, to, data) => invoke({action: "signal", lobby_id: lobbyId, to, data});

// The caller's own matchmaking_queue row (RLS scopes this to own row only).
export function fetchMyQueue() {
    return readRow("matchmaking_queue");
}

// Also refetches on a timer so a missed update can't leave the Searching screen stuck.
// Returns an unsubscribe function.
export function watchQueue(cb) {
    let stopped = false;
    let unwatch = null;
    currentUserId().then((uid) => {
        if (stopped || !uid) return;
        unwatch = watchRows({
            channel: `queue-${uid}`,
            tables: [{table: "matchmaking_queue", filter: `user_id=eq.${uid}`}],
            pollMs: 3000,
            cb,
        });
    });
    return () => {
        stopped = true;
        if (unwatch) unwatch();
    };
}

// The lobby row and its members in slot order. `rules` is null until someone sets it,
// and the match treats null as the defaults. Returns null when the lobby is gone and undefined when a read failed.
export async function fetchLobby(lobbyId) {
    const [lobby, {data: members, error}] = await Promise.all([
        readRow("lobbies", {eq: ["id", lobbyId]}),
        supabase
            .from("lobby_members")
            .select("user_id, slot, iso, ready, is_bot, display_name, profiles(username)")
            .eq("lobby_id", lobbyId)
            .order("slot"),
    ]);
    if (lobby === undefined || error) return undefined;
    if (!lobby) return null;
    return {
        ...lobby,
        rules: lobby.rules ?? null,
        members: (members ?? []).map((m) => ({
            userId: m.user_id,
            slot: m.slot,
            iso: m.iso,
            ready: m.ready,
            isBot: m.is_bot,
            username:
                (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles)?.username ?? m.display_name ?? "Commander",
        })),
    };
}

// Realtime: cb fires on any change to the lobby row or its members (and on a
// heartbeat refetch every 5s as a fallback). Returns an unsubscribe fn.
export function watchLobby(lobbyId, cb) {
    return watchRows({
        channel: `lobby-${lobbyId}`,
        tables: [
            {table: "lobbies", filter: `id=eq.${lobbyId}`},
            {table: "lobby_members", filter: `lobby_id=eq.${lobbyId}`},
        ],
        pollMs: 5000,
        cb,
    });
}
