// The site only reads the player's own profile and stats. Its one write, last_login, goes
// through the db-account function.
import {createClient} from "@supabase/supabase-js";

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(URL, ANON, {
    auth: {persistSession: true, autoRefreshToken: true, storageKey: "domebreak.auth"},
});

export async function signIn(email, password) {
    const {error} = await supabase.auth.signInWithPassword({email, password});
    return {error: error?.message || null};
}

export async function signUp(email, password, username) {
    const {error} = await supabase.auth.signUp({email, password, options: {data: {username}}});
    if (error) return {error: error.message};
    // signUp may not return a session under autoconfirm — sign in to be sure.
    return signIn(email, password);
}

export async function signOut() {
    await supabase.auth.signOut();
}

// The checked user, or null. getSession() doesn't check the token, so use this to decide
// what a visitor may see.
export async function getUser() {
    const {data, error} = await supabase.auth.getUser();
    return error ? null : (data.user ?? null);
}

export function onAuth(cb) {
    const {data} = supabase.auth.onAuthStateChange((_evt, session) => cb(session));
    return () => data.subscription.unsubscribe();
}

export async function fetchProfile() {
    const user = await getUser();
    if (!user) return null;
    const {data} = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (data) return {...data, avatar: user.user_metadata?.avatar ?? null};
    return {
        id: user.id,
        username: user.user_metadata?.username ?? null,
        created_at: user.created_at ?? null,
        avatar: user.user_metadata?.avatar ?? null,
    };
}

export async function fetchStats() {
    const zero = {total_matches: 0, wins: 0, losses: 0, quits: 0, total_playtime_s: 0, last_match_at: null};
    const user = await getUser();
    if (!user) return zero;
    // The database already limits player_stats to the caller's rows; the filter just
    // narrows them.
    const {data} = await supabase.from("player_stats").select("*").eq("user_id", user.id).maybeSingle();
    return data ?? zero;
}

export function touch() {
    return supabase.functions.invoke("db-account", {body: {action: "touch"}}).catch(() => {});
}

// Admins only. Returns a tagged result so the panel can tell "not allowed" (403) from a
// real error.
export async function listBeta() {
    const {
        data: {session},
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return {ok: false, status: 401, error: "Sign in required."};
    try {
        const res = await fetch(`${URL}/functions/v1/db-beta`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                apikey: ANON,
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({action: "list"}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return {ok: false, status: res.status, error: data.error || "Failed to load applications."};
        return {ok: true, applications: data.applications ?? []};
    } catch {
        return {ok: false, status: 0, error: "Network error. Try again."};
    }
}
