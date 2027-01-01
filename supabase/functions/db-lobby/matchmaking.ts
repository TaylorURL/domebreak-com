// Groups queued players into lobbies, launches them and names each one's host. There is no process of its own:
// every waiting player's call runs a step, and guarded updates make overlapping calls safe.
import type {SupabaseClient} from "npm:@supabase/supabase-js@2";

type Waiter = {user_id: string; iso?: string | null; enqueued_at: string; party_id?: string | null; last_seen: string};

// A match forms only once MIN_PLAYERS real players are queued (no bots fill in), up to MAX_PLAYERS.
// Each player takes a nation; the other warring nations are AI and the rest stay neutral, as in single player.
const MIN_PLAYERS = 2;
// Same as HARD_MAX_PLAYERS in src/constants/matches/MatchConstants.js.
const MAX_PLAYERS = 12;
// Once MIN_PLAYERS are queued, how long (from the oldest member's enqueued_at) to wait for more.
// It closes early if the group fills to MAX_PLAYERS.
const MATCH_WINDOW_MS = 12_000;
// The lobby launches this long after it forms even if not everyone is ready; an unready player's
// nation runs as AI until they connect.
const LOBBY_READY_TIMEOUT_MS = 45_000;
// A queued row is matched only if its owner checked in within this many ms (the client does every ~5s),
// so nobody is matched with a player who left.
const QUEUE_STALE_MS = 20_000;
// How long the host has to start a launched match before the next player is asked to.
const HOST_CLAIM_MS = 15_000;
// A running match's host can be replaced after this much silence. Same as HOST_STALE_MS in MatchConstants.js.
const HOST_STALE_MS = 12_000;

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const now = () => new Date().toISOString();

// Keeps only rows whose owner checked in within staleMs, so nobody is matched with a player who went offline.
// A missing or unreadable last_seen counts as offline.
export function liveWaiters<T extends {last_seen?: string | null}>(rows: T[], nowMs: number, staleMs = QUEUE_STALE_MS) {
    return rows.filter((r) => {
        const t = Date.parse(r.last_seen ?? "");
        return Number.isFinite(t) && nowMs - t <= staleMs;
    });
}

// Picks the next group in queue order without splitting a party. A party that doesn't fit waits for the next
// group, unless it is first in line and fills the match alone.
export function buildGroup<T extends {party_id?: string | null}>(rows: T[], maxPlayers = MAX_PLAYERS) {
    const players: T[] = [];
    const usedParties = new Set();
    for (const r of rows) {
        if (players.length >= maxPlayers) break;
        if (!r.party_id) {
            players.push(r);
            continue;
        }
        if (usedParties.has(r.party_id)) continue;
        const partyRows = rows.filter((w) => w.party_id === r.party_id);
        if (players.length === 0 && partyRows.length >= maxPlayers) {
            players.push(...partyRows.slice(0, maxPlayers)); // a full party fills the match alone
            break;
        }
        if (players.length + partyRows.length > maxPlayers) continue; // won't fit now — hold for a fresh group
        usedParties.add(r.party_id);
        players.push(...partyRows);
    }
    return players;
}

// Forms a lobby when enough players are waiting. Every waiting player's heartbeat calls this.
export async function groupWaiters(db: SupabaseClient) {
    const {data} = await db
        .from("matchmaking_queue")
        .select("user_id, iso, enqueued_at, party_id, last_seen")
        .eq("status", "waiting")
        .order("enqueued_at");
    const waiting = liveWaiters((data ?? []) as Waiter[], Date.now());
    const players = buildGroup(waiting);
    if (players.length < MIN_PLAYERS) return;
    const windowElapsed = Date.now() - Date.parse(players[0].enqueued_at) >= MATCH_WINDOW_MS;
    if (players.length < MAX_PLAYERS && !windowElapsed) return; // MIN met — hold briefly for more
    await formLobby(db, players);
}

async function formLobby(db: SupabaseClient, players: Waiter[]) {
    const {data: lobby, error} = await db
        .from("lobbies")
        .insert({host: players[0].user_id, name: "Quick Match", status: "open", max_players: MAX_PLAYERS})
        .select()
        .single();
    if (error || !lobby) return console.error("could not create lobby:", error?.message);

    // Claim the queue rows. Only rows this update changed are used, in case an overlapping call claimed some.
    const {data: claimedRows} = await db
        .from("matchmaking_queue")
        .update({status: "matched", lobby_id: lobby.id})
        .in(
            "user_id",
            players.map((p) => p.user_id),
        )
        .eq("status", "waiting")
        .select("user_id, iso");
    const claimed = (claimedRows ?? []) as {user_id: string; iso: string | null}[];
    const ids = claimed.map((c) => c.user_id);
    // Puts the claimed players back in the queue, for the next heartbeat to group again.
    const undo = async () => {
        if (ids.length) {
            await db
                .from("matchmaking_queue")
                .update({status: "waiting", lobby_id: null})
                .in("user_id", ids)
                .eq("lobby_id", lobby.id);
        }
        await db.from("lobbies").delete().eq("id", lobby.id);
    };
    if (claimed.length < MIN_PLAYERS) return undo();

    const {data: profiles} = await db.from("profiles").select("id, username").in("id", ids);
    const names = new Map((profiles ?? []).map((p) => [p.id, p.username]));
    const {error: seatErr} = await db.from("lobby_members").insert(
        claimed.map((c, slot) => ({
            lobby_id: lobby.id,
            user_id: c.user_id,
            slot,
            is_bot: false,
            display_name: names.get(c.user_id) ?? null,
            iso: c.iso ?? null,
            ready: false,
        })),
    );
    if (seatErr) {
        console.error("could not seat lobby", lobby.id, seatErr.message);
        return undo();
    }
    // A player who pressed Play again since the claim is back in the queue, so the seat here goes.
    const {data: still} = await db
        .from("matchmaking_queue")
        .select("user_id")
        .in("user_id", ids)
        .eq("status", "matched")
        .eq("lobby_id", lobby.id);
    const seated = still ? ids.filter((id) => still.some((s) => s.user_id === id)) : ids;
    const gone = ids.filter((id) => !seated.includes(id));
    if (gone.length) await db.from("lobby_members").delete().eq("lobby_id", lobby.id).in("user_id", gone);
    // The first in line may have been claimed elsewhere, and the host must be seated here.
    if (seated.length && !seated.includes(lobby.host)) {
        await db.from("lobbies").update({host: seated[0]}).eq("id", lobby.id).eq("host", lobby.host);
    }
}

// Launches a lobby once everyone is ready or its time is up, and passes a launched one on when its host has not
// started the match. Every seated player's heartbeat calls this.
export async function advanceLobby(db: SupabaseClient, lobbyId: string) {
    const [{data: lobby}, {data: members}] = await Promise.all([
        db.from("lobbies").select("id, host, status, created_at, updated_at").eq("id", lobbyId).maybeSingle(),
        db.from("lobby_members").select("user_id, ready, slot").eq("lobby_id", lobbyId).order("slot"),
    ]);
    if (!lobby || !members?.length) return;
    if (lobby.status === "open") {
        const timedOut = Date.now() - Date.parse(lobby.created_at) >= LOBBY_READY_TIMEOUT_MS;
        if (!timedOut && !members.every((m) => m.ready)) return;
        await db.from("lobbies").update({status: "starting", updated_at: now()}).eq("id", lobbyId).eq("status", "open");
    } else if (lobby.status === "starting" && Date.now() - Date.parse(lobby.updated_at) >= HOST_CLAIM_MS) {
        const at = members.findIndex((m) => m.user_id === lobby.host);
        await db
            .from("lobbies")
            .update({host: members[(at + 1) % members.length].user_id, updated_at: now()})
            .eq("id", lobbyId)
            .eq("status", "starting")
            .eq("host", lobby.host);
    }
}

// Who hosts a lobby's match, for a caller seated in it.
export async function seatOf(db: SupabaseClient, lobbyId: string) {
    const {data} = await db.from("lobbies").select("host, status").eq("id", lobbyId).maybeSingle();
    return data ?? {host: null, status: "closed"};
}

// Marks the caller's running match alive. False when the caller no longer hosts it.
export async function markAlive(db: SupabaseClient, lobbyId: string, userId: string) {
    const {data} = await db
        .from("lobbies")
        .update({updated_at: now()})
        .eq("id", lobbyId)
        .eq("status", "active")
        .eq("host", userId)
        .select("id");
    return !!data?.length;
}

// Makes the caller host if the current one has gone quiet or released the match. The first caller wins, since the
// update that names it also makes the match fresh again.
export async function takeOver(db: SupabaseClient, lobbyId: string, userId: string) {
    if (await markAlive(db, lobbyId, userId)) return;
    await db
        .from("lobbies")
        .update({host: userId, updated_at: now()})
        .eq("id", lobbyId)
        .eq("status", "active")
        .lt("updated_at", ago(HOST_STALE_MS));
}

// Lets another player take over at once instead of waiting for the host to go stale.
export async function release(db: SupabaseClient, lobbyId: string, userId: string) {
    await db
        .from("lobbies")
        .update({updated_at: ago(HOST_STALE_MS * 10)})
        .eq("id", lobbyId)
        .eq("status", "active")
        .eq("host", userId);
}
