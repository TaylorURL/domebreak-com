// The queue, the lobbies, and the match each lobby plays. A match runs on one player's computer; this function
// says whose, passes the messages players need to connect to each other, and saves the result.
import {createClient} from "npm:@supabase/supabase-js@2";
import {advanceLobby, groupWaiters, markAlive, release, seatOf, takeOver} from "./matchmaking.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// A waiting row with no heartbeat for this long is deleted. It is longer than
// QUEUE_STALE_MS in matchmaking.ts, which is the main check.
const QUEUE_EXPIRE_MS = 30_000;
// A running match nobody has marked alive for this long has no players left.
const MATCH_EXPIRE_MS = 5 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// An offer or answer is a few kilobytes.
const MAX_SIGNAL = 32_000;

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {status, headers: {...CORS, "Content-Type": "application/json"}});

const touch = (db: ReturnType<typeof createClient>, lobbyId: string) =>
    db.from("lobbies").update({updated_at: new Date().toISOString()}).eq("id", lobbyId);

// Housekeeping: closes rooms and matches everyone has left.
async function sweep(db: ReturnType<typeof createClient>) {
    const close = (status: string, ms: number) =>
        db
            .from("lobbies")
            .update({status: "closed"})
            .eq("status", status)
            .lt("updated_at", new Date(Date.now() - ms).toISOString());
    await close("open", 2 * 3600_000);
    await close("starting", MATCH_EXPIRE_MS);
    await close("active", MATCH_EXPIRE_MS);
    // Removes queue rows from players who left without cancelling.
    const qExpire = new Date(Date.now() - QUEUE_EXPIRE_MS).toISOString();
    await db.from("matchmaking_queue").delete().eq("status", "waiting").lt("last_seen", qExpire);
}

// A player's private channel name. Only this function and the player can work it out, so a message arriving there
// came through here, from the sender it names.
async function inboxTopic(lobbyId: string, userId: string) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(SERVICE), {name: "HMAC", hash: "SHA-256"}, false, [
        "sign",
    ]);
    const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`inbox:${lobbyId}:${userId}`));
    return "inbox-" + [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Removes the caller from any open or starting lobby, passing on the host's part if it was theirs. With
// keepMatched, stays in the lobby the queue has just matched the caller to.
async function leaveAll(db: ReturnType<typeof createClient>, userId: string, keepMatched = false) {
    const {data: mine} = await db
        .from("lobby_members")
        .select("lobby_id, lobbies!inner(status)")
        .eq("user_id", userId)
        .in("lobbies.status", ["open", "starting"]);
    let kept: string | null = null;
    if (keepMatched) {
        // Read after the seats: a seat always follows its queue row, so a newly matched lobby is never missed.
        const {data} = await db
            .from("matchmaking_queue")
            .select("status, lobby_id")
            .eq("user_id", userId)
            .maybeSingle();
        if (data?.status === "matched") kept = data.lobby_id;
    }
    for (const m of mine ?? []) {
        if (m.lobby_id === kept) continue;
        await db.from("lobby_members").delete().eq("lobby_id", m.lobby_id).eq("user_id", userId);
        const {data: rest} = await db
            .from("lobby_members")
            .select("user_id, joined_at")
            .eq("lobby_id", m.lobby_id)
            .order("joined_at");
        // The status and host are matched again here, since the match may have started or been passed on meanwhile.
        const change = rest?.length ? {host: rest[0].user_id} : {status: "closed"};
        const update = db.from("lobbies").update(change).eq("id", m.lobby_id).in("status", ["open", "starting"]);
        await (rest?.length ? update.eq("host", userId) : update);
        await touch(db, m.lobby_id);
    }
}

// One matches row per player, as the host scored it. Only rows for this lobby's own members are kept.
async function saveResults(db: ReturnType<typeof createClient>, lobbyId: string, matchId: string, rows: unknown) {
    const {data: members} = await db.from("lobby_members").select("user_id").eq("lobby_id", lobbyId);
    const seated = new Set((members ?? []).map((m) => m.user_id));
    const clean = (Array.isArray(rows) ? rows : []).flatMap((r) => {
        if (!seated.delete(r?.user_id) || !["win", "loss", "quit"].includes(r.result)) return [];
        return {
            user_id: r.user_id,
            started_at: Number.isFinite(Date.parse(r.started_at)) ? r.started_at : null,
            result: r.result,
            nation_iso: typeof r.nation_iso === "string" ? r.nation_iso.slice(0, 3).toUpperCase() : null,
            opponents: Number.isInteger(r.opponents) ? r.opponents : null,
            duration_s: Number.isFinite(r.duration_s) ? Math.max(0, r.duration_s) : null,
            mode: "online",
            match_id: matchId,
            stats: {},
        };
    });
    return clean.length ? await db.from("matches").insert(clean) : {error: null};
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", {headers: CORS});

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const asUser = createClient(URL, ANON, {global: {headers: {Authorization: `Bearer ${jwt}`}}});
    const {data: {user} = {user: null}, error: authErr} = await asUser.auth.getUser();
    if (authErr || !user) return json({error: "unauthorized"}, 401);

    const db = createClient(URL, SERVICE);
    const body = await req.json().catch(() => ({}));

    // Resolve the caller's current open/starting lobby + row once for the
    // member-scoped actions below (set_iso, ready, leave).
    const myLobby = async () => {
        const {data} = await db
            .from("lobby_members")
            .select("lobby_id, slot, ready, iso, lobbies!inner(id, status)")
            .eq("user_id", user.id)
            .in("lobbies.status", ["open", "starting"])
            .maybeSingle();
        if (!data) return null;
        const lob = Array.isArray(data.lobbies) ? data.lobbies[0] : data.lobbies;
        return {member: data, lobby: lob};
    };

    if (body.action === "quick_match") {
        await sweep(db);
        // A build that sends no version cannot link to other players.
        if (typeof body.v !== "string") return json({error: "update required"}, 426);
        const iso =
            typeof body.iso === "string" && /^[A-Za-z]{2,3}$/.test(body.iso.trim())
                ? body.iso.trim().toUpperCase().slice(0, 3)
                : null;
        const {data: existing} = await db
            .from("matchmaking_queue")
            .select("status, lobby_id")
            .eq("user_id", user.id)
            .maybeSingle();
        // Already waiting: keep FIFO place (don't touch enqueued_at) but refresh
        // liveness so re-pressing Play counts as "still here".
        if (existing?.status === "waiting") {
            await db
                .from("matchmaking_queue")
                .update({last_seen: new Date().toISOString()})
                .eq("user_id", user.id)
                .eq("status", "waiting");
            await leaveAll(db, user.id, true);
            return json({ok: true});
        }
        const now = new Date().toISOString();
        const row = {iso, status: "waiting", enqueued_at: now, last_seen: now, lobby_id: null};
        const queue = db.from("matchmaking_queue");
        let error;
        if (existing) {
            // Matches the row as it was read, so an overlapping call cannot requeue a player it just seated.
            const update = queue.update(row).eq("user_id", user.id).eq("status", existing.status);
            ({error} = await (existing.lobby_id
                ? update.eq("lobby_id", existing.lobby_id)
                : update.is("lobby_id", null)));
        } else {
            ({error} = await queue.insert({user_id: user.id, ...row}));
        }
        // 23505 is a duplicate row: an overlapping call has already queued the caller.
        if (error && error.code !== "23505") return json({error: error.message}, 500);
        // Leaves any old lobby after joining the queue: formLobby drops a seat it gave before that.
        await leaveAll(db, user.id, true);
        return json({ok: true});
    }

    if (body.action === "heartbeat_queue") {
        // Keeps the caller's queue row from being removed, without losing their place.
        await db
            .from("matchmaking_queue")
            .update({last_seen: new Date().toISOString()})
            .eq("user_id", user.id)
            .eq("status", "waiting");
        await groupWaiters(db);
        return json({ok: true});
    }

    if (body.action === "cancel") {
        // Safe no-op if the caller has no 'waiting' row (never queued, or
        // already 'matched' — a matched caller must use "leave" instead).
        await db.from("matchmaking_queue").delete().eq("user_id", user.id).eq("status", "waiting");
        return json({ok: true});
    }

    if (body.action === "leave") {
        await leaveAll(db, user.id);
        return json({ok: true});
    }

    // Everything about a running match names its lobby, and the caller must be seated in it.
    if (typeof body.lobby_id === "string") {
        const lobbyId = body.lobby_id;
        const seated = async (userId: unknown) => {
            if (typeof userId !== "string" || !UUID.test(userId) || !UUID.test(lobbyId)) return false;
            const {data} = await db
                .from("lobby_members")
                .select("user_id")
                .eq("lobby_id", lobbyId)
                .eq("user_id", userId)
                .maybeSingle();
            return !!data;
        };
        if (!(await seated(user.id))) return json({error: "not in this lobby"}, 403);

        if (body.action === "inbox") return json({topic: await inboxTopic(lobbyId, user.id)});

        if (body.action === "signal") {
            if (JSON.stringify(body.data ?? null).length > MAX_SIGNAL) return json({error: "too large"}, 413);
            if (!(await seated(body.to))) return json({error: "not in this lobby"}, 403);
            const res = await fetch(`${URL}/realtime/v1/api/broadcast`, {
                method: "POST",
                headers: {apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json"},
                body: JSON.stringify({
                    messages: [
                        {
                            topic: await inboxTopic(lobbyId, body.to),
                            event: "signal",
                            payload: {from: user.id, data: body.data},
                        },
                    ],
                }),
            });
            await res.body?.cancel();
            return res.ok ? json({ok: true}) : json({error: `broadcast ${res.status}`}, 502);
        }

        if (body.action === "claim_match") {
            if (typeof body.match_id !== "string" || !UUID.test(body.match_id)) return json({error: "bad match"}, 400);
            // Updating only where the caller is still the host means one claim wins if the lobby was passed on.
            const {data} = await db
                .from("lobbies")
                .update({status: "active", match_id: body.match_id, updated_at: new Date().toISOString()})
                .eq("id", lobbyId)
                .eq("status", "starting")
                .eq("host", user.id)
                .select("id");
            if (data?.length) return json({ok: true});
            // The host asks again after a lost reply, so a claim that already went through is answered the same way.
            const {data: held} = await db
                .from("lobbies")
                .select("id")
                .eq("id", lobbyId)
                .eq("status", "active")
                .eq("host", user.id)
                .eq("match_id", body.match_id)
                .maybeSingle();
            return held ? json({ok: true}) : json({error: "another player is hosting"}, 409);
        }

        if (body.action === "host_beat") {
            await markAlive(db, lobbyId, user.id);
            return json(await seatOf(db, lobbyId));
        }

        if (body.action === "take_over") {
            await takeOver(db, lobbyId, user.id);
            return json(await seatOf(db, lobbyId));
        }

        if (body.action === "release_match") {
            await release(db, lobbyId, user.id);
            return json({ok: true});
        }

        if (body.action === "finish_match") {
            // Only the update that closes the lobby saves results, so they are saved once.
            const {data} = await db
                .from("lobbies")
                .update({status: "closed", updated_at: new Date().toISOString()})
                .eq("id", lobbyId)
                .eq("status", "active")
                .eq("host", user.id)
                .select("match_id");
            if (!data?.length) return json({error: "not hosting this match"}, 409);
            const {error} = await saveResults(db, lobbyId, data[0].match_id, body.rows);
            if (!error) return json({ok: true});
            // Opened again so the host's retry can save them.
            await db
                .from("lobbies")
                .update({status: "active"})
                .eq("id", lobbyId)
                .eq("status", "closed")
                .eq("host", user.id);
            return json({error: error.message}, 500);
        }

        return json({error: "unknown action"}, 400);
    }

    const ctx = await myLobby();
    if (!ctx) return json({error: "not in a lobby"}, 409);
    const {lobby} = ctx;

    if (body.action === "lobby_beat") {
        await advanceLobby(db, lobby.id);
        return json({ok: true});
    }

    if (body.action === "set_iso") {
        const iso = typeof body.iso === "string" ? body.iso.trim().toUpperCase().slice(0, 3) : "";
        if (!/^[A-Z]{2,3}$/.test(iso)) return json({error: "bad iso"}, 400);
        await db.from("lobby_members").update({iso}).eq("lobby_id", lobby.id).eq("user_id", user.id);
        await touch(db, lobby.id);
        return json({ok: true});
    }

    if (body.action === "ready") {
        await db.from("lobby_members").update({ready: !!body.ready}).eq("lobby_id", lobby.id).eq("user_id", user.id);
        if (lobby.status === "open") await touch(db, lobby.id);
        await advanceLobby(db, lobby.id);
        return json({ok: true});
    }

    if (body.action === "set_rules") {
        // Any member can change the rules; the last change wins. The rules are saved as sent,
        // and the match checks them before use.
        if (typeof body.rules !== "object" || body.rules === null) return json({error: "bad rules"}, 400);
        const {error} = await db.from("lobbies").update({rules: body.rules}).eq("id", lobby.id);
        if (error) return json({error: error.message}, 500);
        await touch(db, lobby.id);
        return json({ok: true});
    }

    return json({error: "unknown action"}, 400);
});
