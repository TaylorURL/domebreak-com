// Play joins `matchmaking_queue` and the server builds and starts the lobby. A client can
// change only its own seat and the shared rules. server_url lists game servers, best first.
import {supabase} from "../supabase/SupabaseService.js";
import {createEdgeInvoker, currentUserId, readRow, watchRows} from "../supabase/DatabaseService.js";

const invoke = createEdgeInvoker("db-lobby");

// Enroll the caller as a 'waiting' matchmaking_queue row. Idempotent server-side.
export const quickMatch = (iso) => invoke({action: "quick_match", ...(iso ? {iso} : {})});
// Delete the caller's 'waiting' row. Safe no-op if already matched / not queued.
export const cancelMatch = () => invoke({action: "cancel"});
// Liveness ping while searching — refreshes the caller's 'waiting' row so the
// server doesn't sweep it as an offline ghost. FIFO place (enqueued_at) is kept.
export const heartbeatQueue = () => invoke({action: "heartbeat_queue"});

export const leaveLobby = () => invoke({action: "leave"});
export const setLobbyIso = (iso) => invoke({action: "set_iso", iso});
export const setReady = (ready) => invoke({action: "ready", ready});
// Shared match rules for this lobby. Any seated member may propose a change;
// the last write wins so the panel behaves like a live shared config.
export const setLobbyRules = (rules) => invoke({action: "set_rules", rules});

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
// and the server treats null as the defaults.
export async function fetchLobby(lobbyId) {
    const [lobby, {data: members}] = await Promise.all([
        readRow("lobbies", {eq: ["id", lobbyId]}),
        supabase
            .from("lobby_members")
            .select("user_id, slot, iso, ready, is_bot, display_name, profiles(username)")
            .eq("lobby_id", lobbyId)
            .order("slot"),
    ]);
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
