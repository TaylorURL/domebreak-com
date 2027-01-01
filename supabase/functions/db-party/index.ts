// A party is a lasting group of friends, separate from a match lobby. All writes happen
// here, so a client can't fake being a member.
import {createClient} from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Same as HARD_MAX_PLAYERS in src/constants/matches/MatchConstants.js, so a party never outgrows a match.
const MAX_SEATS = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {status, headers: {...CORS, "Content-Type": "application/json"}});

type DB = ReturnType<typeof createClient>;

// The caller's current party membership row, if any.
async function myParty(db: DB, uid: string) {
    const {data} = await db.from("party_members").select("party_id").eq("user_id", uid).maybeSingle();
    return data?.party_id ?? null;
}

async function areFriends(db: DB, a: string, b: string) {
    // An id with a comma or dot could inject filters into .or(), so anything that isn't a
    // uuid is rejected.
    if (!UUID.test(a) || !UUID.test(b)) return false;
    const {data} = await db
        .from("friendships")
        .select("id")
        .eq("status", "accepted")
        .or(`and(requester.eq.${a},addressee.eq.${b}),and(requester.eq.${b},addressee.eq.${a})`)
        .maybeSingle();
    return !!data;
}

// Full state for a party: settings + seated members with usernames.
async function partyState(db: DB, partyId: string) {
    const {data: party} = await db.from("parties").select("*").eq("id", partyId).maybeSingle();
    if (!party) return null;
    const {data: members} = await db
        .from("party_members")
        .select("user_id, iso, ready, joined_at, profiles(username)")
        .eq("party_id", partyId)
        .order("joined_at");
    const roster = (members ?? []).map((m: Record<string, unknown>) => ({
        user_id: m.user_id,
        username: (m.profiles as {username?: string} | null)?.username ?? null,
        iso: m.iso ?? null,
        ready: !!m.ready,
        is_leader: m.user_id === party.leader,
    }));
    return {party, members: roster};
}

// Remove a user from their party; if they lead it, hand off to the earliest
// remaining member, or close the party when it empties.
async function leaveParty(db: DB, partyId: string, uid: string) {
    await db.from("party_members").delete().eq("party_id", partyId).eq("user_id", uid);
    await db.from("party_invites").delete().eq("party_id", partyId).eq("to_user", uid);
    const membersLeft = async () => {
        const {data, error} = await db
            .from("party_members")
            .select("user_id")
            .eq("party_id", partyId)
            .order("joined_at");
        return error ? null : (data ?? []).map((m) => m.user_id as string);
    };
    let rest = await membersLeft();
    // Checked again after each handoff, because the new leader may have left while being named.
    for (let gone = uid; rest?.length && !rest.includes(gone); rest = await membersLeft()) {
        const leader = rest[0];
        const {data: named} = await db
            .from("parties")
            .update({leader, updated_at: new Date().toISOString()})
            .eq("id", partyId)
            .eq("leader", gone)
            .select("id");
        if (!named?.length) return;
        gone = leader;
    }
    if (rest?.length === 0) await db.from("parties").delete().eq("id", partyId); // cascades members/invites
}

// Overlapping create and join calls can seat a player in two parties. Each call then keeps the same one.
async function keepOneParty(db: DB, uid: string) {
    const {data} = await db.from("party_members").select("party_id").eq("user_id", uid).order("party_id");
    const [kept, ...extra] = (data ?? []).map((m) => m.party_id as string);
    for (const partyId of extra) await leaveParty(db, partyId, uid);
    return kept ?? null;
}

// Puts every member in the queue, tagged with the party so the matchmaker seats them together. A party already
// seated in one lobby keeps it. Returns {}, {lobby_id} or {error}.
async function queueParty(db: DB, partyId: string, members: Record<string, unknown>[]) {
    const ids = members.map((m) => m.user_id as string);
    // Rows before seats: a seat always follows its queue row, so a match made since then keeps its row below.
    const {data: rows, error: rowsErr} = await db
        .from("matchmaking_queue")
        .select("user_id, iso, status, party_id, lobby_id")
        .in("user_id", ids);
    const {data: seats, error: seatsErr} = await db
        .from("lobby_members")
        .select("user_id, lobby_id, lobbies!inner(status)")
        .in("user_id", ids)
        .in("lobbies.status", ["open", "starting"]);
    const readErr = rowsErr ?? seatsErr;
    if (readErr) return {error: readErr.message};
    if (seats?.length) {
        const lobbyId = seats[0].lobby_id as string;
        const together = seats.length === ids.length && seats.every((s) => s.lobby_id === lobbyId);
        return together ? {lobby_id: lobbyId} : {error: "a party member is already in a lobby"};
    }

    const now = new Date().toISOString();
    const queued = members.map((m) => ({
        user_id: m.user_id,
        iso: m.iso ?? null,
        status: "waiting",
        enqueued_at: now,
        last_seen: now,
        party_id: partyId,
        lobby_id: null,
    }));
    // Every change matches the row as it was read, so a member matched meanwhile keeps the new match.
    for (const r of rows ?? []) {
        const mine = queued.find((q) => q.user_id === r.user_id)!;
        if (r.status !== "waiting") {
            const old = db.from("matchmaking_queue").delete().eq("user_id", r.user_id).eq("status", r.status);
            await (r.lobby_id ? old.eq("lobby_id", r.lobby_id) : old.is("lobby_id", null));
        } else if (r.party_id !== partyId || (r.iso ?? null) !== mine.iso) {
            const change = r.party_id === partyId ? {iso: mine.iso} : mine;
            await db.from("matchmaking_queue").update(change).eq("user_id", r.user_id).eq("status", "waiting");
        }
    }
    // Skips members who have a row. The rest go in together, so the matchmaker never sees half of them.
    const {error} = await db.from("matchmaking_queue").upsert(queued, {onConflict: "user_id", ignoreDuplicates: true});

    // A lobby that was still seating a member when its row went may have added the seat since.
    const left = (rows ?? []).flatMap((r) => r.lobby_id ?? []);
    if (left.length) {
        const {data: open} = await db.from("lobbies").select("id").in("id", left).in("status", ["open", "starting"]);
        const openIds = (open ?? []).map((l) => l.id as string);
        if (openIds.length) await db.from("lobby_members").delete().in("lobby_id", openIds).in("user_id", ids);
    }
    return error ? {error: error.message} : {};
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", {headers: CORS});

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const asUser = createClient(URL, ANON, {global: {headers: {Authorization: `Bearer ${jwt}`}}});
    const {data: {user} = {user: null}, error: authErr} = await asUser.auth.getUser();
    if (authErr || !user) return json({error: "unauthorized"}, 401);
    const uid = user.id;

    const db = createClient(URL, SERVICE);
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // Housekeeping: drop parties abandoned for over 3h so presence stays clean.
    await db
        .from("parties")
        .delete()
        .lt("updated_at", new Date(Date.now() - 3 * 3600_000).toISOString());

    const leaderOf = async (partyId: string) => {
        const {data} = await db
            .from("parties")
            .select("leader, status, max_seats, join_mode, updated_at")
            .eq("id", partyId)
            .maybeSingle();
        return data;
    };

    if (action === "create") {
        const existing = await myParty(db, uid);
        if (existing) await leaveParty(db, existing, uid);
        const join_mode = ["open", "invite", "both"].includes(body.join_mode) ? body.join_mode : "both";
        const {data: party, error} = await db
            .from("parties")
            .insert({leader: uid, join_mode, max_seats: MAX_SEATS})
            .select()
            .single();
        if (error || !party) return json({error: error?.message || "create failed"}, 500);
        await db.from("party_members").insert({party_id: party.id, user_id: uid, iso: body.iso ?? null});
        return json(await partyState(db, (await keepOneParty(db, uid)) ?? party.id));
    }

    if (action === "get") {
        const pid = body.party_id;
        if (!pid) return json({error: "party_id required"}, 400);
        // This action takes a party id from the request, and those ids are shared in
        // invites, so it checks the caller is a member.
        if ((await myParty(db, uid)) !== pid) return json({error: "not in this party"}, 403);
        const state = await partyState(db, pid);
        if (!state) return json({party: null, members: []});
        return json(state);
    }

    if (action === "set_join_mode") {
        const pid = await myParty(db, uid);
        const party = pid && (await leaderOf(pid));
        if (!pid || !party || party.leader !== uid) return json({error: "not the party leader"}, 403);
        if (!["open", "invite", "both"].includes(body.join_mode)) return json({error: "bad mode"}, 400);
        await db
            .from("parties")
            .update({join_mode: body.join_mode, updated_at: new Date().toISOString()})
            .eq("id", pid);
        return json(await partyState(db, pid));
    }

    if (action === "set_iso") {
        const pid = await myParty(db, uid);
        if (!pid) return json({error: "not in a party"}, 400);
        await db
            .from("party_members")
            .update({iso: body.iso ?? null})
            .eq("party_id", pid)
            .eq("user_id", uid);
        return json(await partyState(db, pid));
    }

    if (action === "ready") {
        const pid = await myParty(db, uid);
        if (!pid) return json({error: "not in a party"}, 400);
        await db.from("party_members").update({ready: !!body.ready}).eq("party_id", pid).eq("user_id", uid);
        return json(await partyState(db, pid));
    }

    if (action === "invite") {
        const pid = await myParty(db, uid);
        if (!pid) return json({error: "not in a party"}, 400);
        const target = body.to_user;
        if (!target || target === uid || !UUID.test(target)) return json({error: "bad target"}, 400);
        if (!(await areFriends(db, uid, target))) return json({error: "not friends"}, 403);
        await db
            .from("party_invites")
            .upsert({party_id: pid, from_user: uid, to_user: target}, {onConflict: "party_id,to_user"});
        return json({ok: true});
    }

    if (action === "join") {
        const pid = body.party_id;
        if (!pid) return json({error: "party_id required"}, 400);
        const party = await leaderOf(pid);
        if (!party || party.status !== "open") return json({error: "party unavailable"}, 400);
        const maxSeats = party.max_seats ?? MAX_SEATS;
        const seatsTaken = async () => {
            const {count} = await db
                .from("party_members")
                .select("*", {count: "exact", head: true})
                .eq("party_id", pid);
            return count ?? 0;
        };
        if ((await seatsTaken()) >= maxSeats) return json({error: "party full"}, 400);
        // Joining needs an invite, or friendship with the leader when join_mode allows
        // open joins.
        const {data: invite} = await db
            .from("party_invites")
            .select("party_id")
            .eq("party_id", pid)
            .eq("to_user", uid)
            .maybeSingle();
        const mode = party.join_mode;
        const openOk = (mode === "open" || mode === "both") && (await areFriends(db, uid, party.leader));
        const inviteOk = (mode === "invite" || mode === "both") && !!invite;
        if (!openOk && !inviteOk) return json({error: "cannot join this party"}, 403);
        const existing = await myParty(db, uid);
        if (existing && existing !== pid) await leaveParty(db, existing, uid);
        await db.from("party_members").upsert({party_id: pid, user_id: uid}, {onConflict: "party_id,user_id"});
        // Counted again with the caller seated: players joining at once can all pass the first count.
        if (existing !== pid && (await seatsTaken()) > maxSeats) {
            await db.from("party_members").delete().eq("party_id", pid).eq("user_id", uid);
            return json({error: "party full"}, 400);
        }
        await db.from("party_invites").delete().eq("party_id", pid).eq("to_user", uid);
        return json(await partyState(db, (await keepOneParty(db, uid)) ?? pid));
    }

    if (action === "leave") {
        const pid = await myParty(db, uid);
        if (pid) await leaveParty(db, pid, uid);
        return json({ok: true});
    }

    if (action === "kick") {
        const pid = await myParty(db, uid);
        const party = pid && (await leaderOf(pid));
        if (!pid || !party || party.leader !== uid) return json({error: "not the party leader"}, 403);
        if (body.user_id && body.user_id !== uid) await leaveParty(db, pid, body.user_id);
        return json(await partyState(db, pid));
    }

    if (action === "launch_private" || action === "queue_public") {
        // A build that sends no version cannot link to other players.
        if (typeof body.v !== "string") return json({error: "update required"}, 426);
        const pid = await myParty(db, uid);
        const party = pid && (await leaderOf(pid));
        if (!pid || !party || party.leader !== uid) return json({error: "not the party leader"}, 403);
        const {data: members} = await db
            .from("party_members")
            .select("user_id, iso, profiles(username)")
            .eq("party_id", pid)
            .order("joined_at");
        const seated = members ?? [];
        if (seated.length === 0) return json({error: "empty party"}, 400);

        if (action === "launch_private") {
            // Mirror formLobby in db-lobby: open lobby -> seat members -> flip to 'starting'.
            // The leader's game hosts the match and AI fills the rest.
            const {data: lobby, error: lErr} = await db
                .from("lobbies")
                .insert({host: uid, name: "Party", status: "open", max_players: seated.length})
                .select()
                .single();
            if (lErr || !lobby) return json({error: lErr?.message || "lobby failed"}, 500);
            const memberRows = seated.map((m: Record<string, unknown>, i: number) => ({
                lobby_id: lobby.id,
                user_id: m.user_id,
                slot: i,
                is_bot: false,
                display_name: (m.profiles as {username?: string} | null)?.username ?? null,
                iso: m.iso ?? null,
                ready: true,
            }));
            const {error: mErr} = await db.from("lobby_members").insert(memberRows);
            if (mErr) {
                await db.from("lobbies").update({status: "closed"}).eq("id", lobby.id);
                return json({error: mErr.message}, 500);
            }
            await db
                .from("lobbies")
                .update({status: "starting", updated_at: new Date().toISOString()})
                .eq("id", lobby.id);
            // Stamp the lobby on the party so every member's client (watching the
            // party) picks it up and connects, not just the leader.
            const {data: launched} = await db
                .from("parties")
                .update({status: "launching", lobby_id: lobby.id, updated_at: new Date().toISOString()})
                .eq("id", pid)
                .eq("updated_at", party.updated_at)
                .select("id");
            if (!launched?.length) {
                // The party changed or launched meanwhile. Two lobbies would leave its members seated in both.
                await db.from("lobbies").update({status: "closed"}).eq("id", lobby.id);
                return json({error: "party changed, try again"}, 409);
            }
            return json({ok: true, lobby_id: lobby.id});
        }

        // Taken before queueing, so a private launch that overlaps this call gives up its lobby.
        const {data: taken} = await db
            .from("parties")
            .update({status: "launching", updated_at: new Date().toISOString()})
            .eq("id", pid)
            .eq("updated_at", party.updated_at)
            .select("id");
        if (!taken?.length) return json({error: "party changed, try again"}, 409);
        const queued = await queueParty(db, pid, seated);
        if (!queued.error) return json({ok: true, queued: seated.length, ...queued});
        await db.from("parties").update({status: party.status}).eq("id", pid);
        return json({error: queued.error}, 409);
    }

    return json({error: "unknown action"}, 400);
});
