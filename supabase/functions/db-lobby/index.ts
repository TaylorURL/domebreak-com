// MatchmakerService.js on the game server forms and starts lobbies. This function only
// joins or leaves the queue and changes the caller's own seat.
import {createClient} from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// A waiting row with no heartbeat for this long is deleted. It is longer than the
// matchmaker's 20s QUEUE_STALE_MS, which is the main check.
const QUEUE_EXPIRE_MS = 30_000;

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {status, headers: {...CORS, "Content-Type": "application/json"}});

const touch = (db: ReturnType<typeof createClient>, lobbyId: string) =>
    db.from("lobbies").update({updated_at: new Date().toISOString()}).eq("id", lobbyId);

// Housekeeping on every call: un-stick lobbies the server never claimed and
// close abandoned rooms so the browser stays clean.
async function sweep(db: ReturnType<typeof createClient>) {
    const cutoff = new Date(Date.now() - 45_000).toISOString();
    await db.from("lobbies").update({status: "open"}).eq("status", "starting").lt("updated_at", cutoff);
    const stale = new Date(Date.now() - 2 * 3600_000).toISOString();
    await db.from("lobbies").update({status: "closed"}).eq("status", "open").lt("updated_at", stale);
    // Removes queue rows from players who left without cancelling.
    const qExpire = new Date(Date.now() - QUEUE_EXPIRE_MS).toISOString();
    await db.from("matchmaking_queue").delete().eq("status", "waiting").lt("last_seen", qExpire);
}

// Removes the caller from any open or starting lobby. Old lobbies with a host still work.
async function leaveAll(db: ReturnType<typeof createClient>, userId: string) {
    const {data: mine} = await db
        .from("lobby_members")
        .select("lobby_id, lobbies!inner(id, host, status)")
        .eq("user_id", userId)
        .in("lobbies.status", ["open", "starting"]);
    for (const m of mine ?? []) {
        await db.from("lobby_members").delete().eq("lobby_id", m.lobby_id).eq("user_id", userId);
        const lob = Array.isArray(m.lobbies) ? m.lobbies[0] : m.lobbies;
        const {data: rest} = await db
            .from("lobby_members")
            .select("user_id, joined_at")
            .eq("lobby_id", m.lobby_id)
            .order("joined_at");
        if (!rest?.length) {
            await db.from("lobbies").update({status: "closed"}).eq("id", m.lobby_id);
        } else if (lob?.host && lob.host === userId) {
            // Only legacy hosted lobbies have a host to reassign; quick-match
            // lobbies never do (host is null), so this branch is inert for them.
            await db.from("lobbies").update({host: rest[0].user_id}).eq("id", m.lobby_id);
        }
        await touch(db, m.lobby_id);
    }
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", {headers: CORS});

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const asUser = createClient(URL, ANON, {global: {headers: {Authorization: `Bearer ${jwt}`}}});
    const {data: {user} = {user: null}, error: authErr} = await asUser.auth.getUser();
    if (authErr || !user) return json({error: "unauthorized"}, 401);

    const db = createClient(URL, SERVICE);
    const body = await req.json().catch(() => ({}));
    await sweep(db);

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
        // Leaves any old lobby first, then joins the queue. Joining twice is fine and keeps
        // the caller's place in line.
        await leaveAll(db, user.id);
        const iso =
            typeof body.iso === "string" && /^[A-Za-z]{2,3}$/.test(body.iso.trim())
                ? body.iso.trim().toUpperCase().slice(0, 3)
                : null;
        const {data: existing} = await db
            .from("matchmaking_queue")
            .select("user_id, status")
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
            return json({ok: true});
        }
        const now = new Date().toISOString();
        const {error} = await db
            .from("matchmaking_queue")
            .upsert({user_id: user.id, iso, status: "waiting", enqueued_at: now, last_seen: now, lobby_id: null});
        if (error) return json({error: error.message}, 500);
        return json({ok: true});
    }

    if (body.action === "heartbeat_queue") {
        // Keeps the caller's queue row from being removed, without losing their place.
        await db
            .from("matchmaking_queue")
            .update({last_seen: new Date().toISOString()})
            .eq("user_id", user.id)
            .eq("status", "waiting");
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

    const ctx = await myLobby();
    if (!ctx) return json({error: "not in a lobby"}, 409);
    const {lobby} = ctx;

    if (body.action === "set_iso") {
        const iso = typeof body.iso === "string" ? body.iso.trim().toUpperCase().slice(0, 3) : "";
        if (!/^[A-Z]{2,3}$/.test(iso)) return json({error: "bad iso"}, 400);
        await db.from("lobby_members").update({iso}).eq("lobby_id", lobby.id).eq("user_id", user.id);
        await touch(db, lobby.id);
        return json({ok: true});
    }

    if (body.action === "ready") {
        await db.from("lobby_members").update({ready: !!body.ready}).eq("lobby_id", lobby.id).eq("user_id", user.id);
        await touch(db, lobby.id);
        return json({ok: true});
    }

    if (body.action === "set_rules") {
        // Any member can change the rules; the last change wins. The rules are saved as sent,
        // and the game server checks them before use.
        if (typeof body.rules !== "object" || body.rules === null) return json({error: "bad rules"}, 400);
        const {error} = await db.from("lobbies").update({rules: body.rules}).eq("id", lobby.id);
        if (error) return json({error: error.message}, 500);
        await touch(db, lobby.id);
        return json({ok: true});
    }

    return json({error: "unknown action"}, 400);
});
