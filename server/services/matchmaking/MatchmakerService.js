// Puts queued players into lobbies (real players only) and sets each lobby to 'starting' for claimLobby.
// Writes use the server's own `db` client, never a player's login.
import {
    LOBBY_READY_TIMEOUT_MS,
    MATCH_WINDOW_MS,
    MAX_PLAYERS,
    MIN_PLAYERS,
    QUEUE_STALE_MS,
} from "../../constants/servers/ServerConfig.js";

// Keeps only rows whose owner checked in within staleMs, so nobody is matched with a player who went offline.
// A missing or unreadable last_seen counts as offline.
export function liveWaiters(rows, nowMs, staleMs = QUEUE_STALE_MS) {
    return rows.filter((r) => {
        const t = Date.parse(r.last_seen);
        return Number.isFinite(t) && nowMs - t <= staleMs;
    });
}

// Picks the next group in queue order without splitting a party. A party that doesn't fit waits for the next
// group, unless it is first in line and fills the match alone.
export function buildGroup(rows, maxPlayers = MAX_PLAYERS) {
    const players = [];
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

const SWEEP_MS = 1000; // fires window-expiry when there's no new queue event
const READY_POLL_MS = 700; // per-lobby all-ready re-check cadence

// Per-lobby bookkeeping so timers/intervals get cleared exactly once, the
// moment a lobby leaves 'open' (claimed by auto-launch or otherwise closed).
const lobbyState = new Map(); // lobbyId -> {timers: Set<Timeout>, readyPoll: Timeout|null, closed: boolean}

function trackLobby(lobbyId) {
    if (!lobbyState.has(lobbyId)) lobbyState.set(lobbyId, {timers: new Set(), readyPoll: null, closed: false});
    return lobbyState.get(lobbyId);
}

function clearLobbyState(lobbyId) {
    const st = lobbyState.get(lobbyId);
    if (!st) return;
    st.closed = true;
    for (const t of st.timers) clearTimeout(t);
    if (st.readyPoll) clearInterval(st.readyPoll);
    lobbyState.delete(lobbyId);
}

function setLobbyTimeout(lobbyId, fn, ms) {
    const st = trackLobby(lobbyId);
    const t = setTimeout(() => {
        st.timers.delete(t);
        if (!st.closed) fn();
    }, ms);
    st.timers.add(t);
    return t;
}

export function startMatchmaker(db, log) {
    // Players being grouped right now, so two overlapping sweeps don't group them twice. The guarded
    // 'waiting' -> 'matched' update is what really prevents it; this only saves wasted work.
    const claiming = new Set();

    async function sweep() {
        let waiting;
        try {
            const {data, error} = await db
                .from("matchmaking_queue")
                .select("user_id, iso, enqueued_at, party_id, last_seen")
                .eq("status", "waiting")
                .order("enqueued_at");
            if (error) throw error;
            // Drop rows already being formed by an overlapping sweep, then drop
            // stale rows whose owner has gone offline — never seat a ghost.
            waiting = liveWaiters(
                (data ?? []).filter((r) => !claiming.has(r.user_id)),
                Date.now(),
            );
        } catch (e) {
            log("matchmaker: sweep read failed:", e?.message || e);
            return;
        }
        // Real players only: never form below MIN_PLAYERS. A single waiter keeps
        // waiting until a second real player queues.
        if (waiting.length < MIN_PLAYERS) return;

        // Build the next group (parties kept intact) from the live waiters.
        const players = buildGroup(waiting, MAX_PLAYERS);
        if (players.length < MIN_PLAYERS) return;

        const anchorAgeMs = Date.now() - Date.parse(players[0].enqueued_at);
        const groupFull = players.length >= MAX_PLAYERS;
        const windowElapsed = anchorAgeMs >= MATCH_WINDOW_MS;
        if (!groupFull && !windowElapsed) return; // MIN met — hold briefly for more
        for (const p of players) claiming.add(p.user_id);
        try {
            await formLobby(db, log, players);
        } catch (e) {
            log("matchmaker: form lobby failed:", e?.message || e);
        } finally {
            for (const p of players) claiming.delete(p.user_id);
        }
    }

    setInterval(() => void sweep(), SWEEP_MS);
    void sweep(); // don't wait a full interval for the very first check

    // Realtime only makes a new player get grouped sooner; the 1s sweep still does the job if it drops.
    try {
        db.channel("db-server-matchmaking")
            .on("postgres_changes", {event: "*", schema: "public", table: "matchmaking_queue"}, (payload) => {
                if (payload.new?.status === "waiting") void sweep();
            })
            .subscribe((status) => log("matchmaker realtime:", status));
    } catch (e) {
        log("matchmaker: realtime subscribe failed (sweep interval still covers grouping):", e?.message || e);
    }

    log(
        "matchmaker started (real players only): min",
        MIN_PLAYERS,
        "max",
        MAX_PLAYERS,
        "window",
        MATCH_WINDOW_MS + "ms",
        "timeout",
        LOBBY_READY_TIMEOUT_MS + "ms",
    );
}

async function formLobby(db, log, players) {
    // 1. Create the lobby. host can't be null, so the first player fills it, but db-lobby gives the host
    // no extra powers.
    const anchor = players[0];
    const {data: lobby, error: lobbyErr} = await db
        .from("lobbies")
        .insert({host: anchor.user_id, name: "Quick Match", status: "open", max_players: MAX_PLAYERS})
        .select()
        .single();
    if (lobbyErr || !lobby) {
        log("matchmaker: could not create lobby:", lobbyErr?.message);
        return;
    }

    // 2. Claim the queue rows. Only rows this update changed are used, in case another server claimed some.
    const userIds = players.map((p) => p.user_id);
    const {data: claimedRows, error: claimErr} = await db
        .from("matchmaking_queue")
        .update({status: "matched", lobby_id: lobby.id})
        .in("user_id", userIds)
        .eq("status", "waiting")
        .select("user_id, iso");
    if (claimErr) {
        log("matchmaker: queue claim failed:", claimErr.message);
        await db.from("lobbies").delete().eq("id", lobby.id);
        return;
    }
    const claimed = claimedRows ?? [];
    // Too few players claimed: put them back to 'waiting' and delete the lobby, so the next sweep
    // groups them again.
    if (claimed.length < MIN_PLAYERS) {
        if (claimed.length) {
            await db
                .from("matchmaking_queue")
                .update({status: "waiting", lobby_id: null})
                .in(
                    "user_id",
                    claimed.map((c) => c.user_id),
                );
        }
        await db.from("lobbies").delete().eq("id", lobby.id);
        return;
    }

    trackLobby(lobby.id);

    // 3. Insert human lobby_members (slots 0..H-1), fetching each username so
    // display_name is populated even before claimLobby's own profiles join.
    const memberRows = [];
    for (let i = 0; i < claimed.length; i++) {
        const h = claimed[i];
        let username = null;
        try {
            const {data: prof} = await db.from("profiles").select("username").eq("id", h.user_id).maybeSingle();
            username = prof?.username ?? null;
        } catch {
            /* fall back to null; claimLobby's join covers it too */
        }
        memberRows.push({
            lobby_id: lobby.id,
            user_id: h.user_id,
            slot: i,
            is_bot: false,
            display_name: username,
            iso: h.iso ?? null,
            ready: false,
        });
    }

    const {error: insertErr} = await db.from("lobby_members").insert(memberRows);
    if (insertErr) {
        log("matchmaker: member insert failed for lobby", lobby.id, ":", insertErr.message);
        // Close it now: db-lobby's cleanup leaves an 'open' lobby for two hours, and players would see it
        // half-filled.
        await db.from("lobbies").update({status: "closed"}).eq("id", lobby.id);
        clearLobbyState(lobby.id);
        return;
    }

    log("matchmaker: formed lobby", lobby.id, "players", memberRows.length);

    // 4. Auto-launch: poll all-ready on an interval, plus a hard timeout ceiling
    // that launches regardless of ready state.
    const st = trackLobby(lobby.id);
    st.readyPoll = setInterval(() => void checkAutoLaunch(db, log, lobby.id), READY_POLL_MS);
    setLobbyTimeout(lobby.id, () => void forceLaunch(db, log, lobby.id), LOBBY_READY_TIMEOUT_MS);
    void checkAutoLaunch(db, log, lobby.id); // in case everyone is already ready
}

async function checkAutoLaunch(db, log, lobbyId) {
    const st = lobbyState.get(lobbyId);
    if (!st || st.closed) return;
    try {
        const {data: members} = await db.from("lobby_members").select("ready").eq("lobby_id", lobbyId);
        if (!members?.length) return;
        if (!members.every((m) => m.ready)) return;
        const {data: launched} = await db
            .from("lobbies")
            .update({status: "starting", updated_at: new Date().toISOString()})
            .eq("id", lobbyId)
            .eq("status", "open")
            .select()
            .maybeSingle();
        if (launched) {
            log("matchmaker: all-ready launch", lobbyId);
            clearLobbyState(lobbyId);
        }
    } catch (e) {
        log("matchmaker: auto-launch check failed", lobbyId, e?.message || e);
    }
}

async function forceLaunch(db, log, lobbyId) {
    try {
        const {data: launched} = await db
            .from("lobbies")
            .update({status: "starting", updated_at: new Date().toISOString()})
            .eq("id", lobbyId)
            .eq("status", "open")
            .select()
            .maybeSingle();
        if (launched) {
            log("matchmaker: ready-timeout launch", lobbyId);
            clearLobbyState(lobbyId);
        }
    } catch (e) {
        log("matchmaker: force-launch failed", lobbyId, e?.message || e);
    }
}
