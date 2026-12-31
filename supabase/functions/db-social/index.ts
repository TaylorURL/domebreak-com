// The caller's id comes from the token; the request names only the other person.
import {createClient} from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {status, headers: {...CORS, "Content-Type": "application/json"}});

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", {headers: CORS});

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const asUser = createClient(URL, ANON, {global: {headers: {Authorization: `Bearer ${jwt}`}}});
    const {data: {user} = {user: null}, error: authErr} = await asUser.auth.getUser();
    if (authErr || !user) return json({error: "unauthorized"}, 401);

    const db = createClient(URL, SERVICE);
    const body = await req.json().catch(() => ({}));

    if (body.action === "request") {
        const uname = typeof body.username === "string" ? body.username.trim() : "";
        if (!uname) return json({error: "username required"}, 400);
        // Escaped, because ilike reads % and _ as wildcards. It reads * as one too, with no escape, so the
        // name found is compared as well.
        const exact = uname.replace(/[\\%_]/g, "\\$&");
        const {data: target} = await db.from("profiles").select("id, username").ilike("username", exact).maybeSingle();
        if (target?.username?.toLowerCase() !== uname.toLowerCase())
            return json({error: "no commander by that name"}, 404);
        if (target.id === user.id) return json({error: "that's you"}, 400);
        const between = () =>
            db
                .from("friendships")
                .select("id, status, requester, addressee")
                .or(
                    `and(requester.eq.${user.id},addressee.eq.${target.id}),and(requester.eq.${target.id},addressee.eq.${user.id})`,
                )
                .order("id");
        const {data: existing} = await between();
        const fwd = existing?.find((f) => f.requester === user.id);
        const rev = existing?.find((f) => f.requester === target.id);
        if (fwd || rev?.status === "accepted") return json({ok: true, already: true});
        if (rev) {
            // they already sent a request, so asking back accepts it
            const {error} = await db.from("friendships").update({status: "accepted"}).eq("id", rev.id);
            if (error) return json({error: error.message}, 500);
            return json({ok: true, accepted: true});
        }
        const {error} = await db.from("friendships").insert({requester: user.id, addressee: target.id});
        // 23505 is a duplicate row: an overlapping call has already sent this request.
        if (error) return error.code === "23505" ? json({ok: true, already: true}) : json({error: error.message}, 500);
        // Overlapping requests can leave several rows. Each call keeps the same one, accepted if both people asked.
        const [kept, ...extra] = (await between()).data ?? [];
        if (!extra.length) return json({ok: true});
        const mutual = [kept, ...extra].some((f) => f.requester === target.id);
        if (mutual) await db.from("friendships").update({status: "accepted"}).eq("id", kept.id);
        await db
            .from("friendships")
            .delete()
            .in(
                "id",
                extra.map((f) => f.id),
            );
        return json(mutual ? {ok: true, accepted: true} : {ok: true});
    }

    if (body.action === "accept") {
        const {error, count} = await db
            .from("friendships")
            .update({status: "accepted"}, {count: "exact"})
            .eq("id", body.id)
            .eq("addressee", user.id)
            .eq("status", "pending");
        if (error) return json({error: error.message}, 500);
        if (!count) return json({error: "no such pending request"}, 404);
        return json({ok: true});
    }

    if (body.action === "remove") {
        const {error, count} = await db
            .from("friendships")
            .delete({count: "exact"})
            .eq("id", body.id)
            .or(`requester.eq.${user.id},addressee.eq.${user.id}`);
        if (error) return json({error: error.message}, 500);
        if (!count) return json({error: "not yours to remove"}, 404);
        return json({ok: true});
    }

    return json({error: "unknown action"}, 400);
});
