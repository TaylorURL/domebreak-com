// Database helpers shared by the account, lobby, party and social code.

import {supabase} from "./SupabaseService.js";

// `retries` retries only when the call itself fails, not when it returns `{error}`. `refused` is true when
// the server answered no, and false when the reply was lost or the server failed.
export function createEdgeInvoker(fnName, opts = {}) {
    const {retries = 0} = opts;
    return async (body) => {
        for (let attempt = 0; attempt <= retries; attempt++) {
            const {data, error} = await supabase.functions.invoke(fnName, {body});
            if (!error) return data ?? {ok: true};
            if (attempt === retries) {
                return {error: error.message || String(error), refused: [400, 403].includes(error.context?.status)};
            }
        }
        return {error: "unreachable"};
    };
}

// Uses the cached session first to avoid waiting on the auth lock.
export async function currentUserId() {
    const {data} = await supabase.auth.getSession();
    return data?.session?.user?.id ?? null;
}

// Returns `fallback` when there is no row and undefined when the read failed. Leave out `eq` to read the
// user's own row.
export async function readRow(table, opts = {}) {
    const {select = "*", eq, fallback = null} = opts;
    let q = supabase.from(table).select(select);
    if (eq) q = q.eq(eq[0], eq[1]);
    const {data, error} = await q.maybeSingle();
    return error ? undefined : (data ?? fallback);
}

// Also polls on a timer so a missed update can't leave the screen stuck.
// tables: [{table, filter, event = "*", schema = "public"}]
export function watchRows({channel, tables, pollMs = 5000, cb}) {
    let ch = supabase.channel(channel);
    for (const t of tables) {
        ch = ch.on(
            "postgres_changes",
            {
                event: t.event || "*",
                schema: t.schema || "public",
                table: t.table,
                filter: t.filter,
            },
            cb,
        );
    }
    ch.subscribe();
    const poll = pollMs > 0 ? setInterval(cb, pollMs) : null;
    return () => {
        if (poll) clearInterval(poll);
        supabase.removeChannel(ch);
    };
}
