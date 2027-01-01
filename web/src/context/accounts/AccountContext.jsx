import {createContext, useCallback, useEffect, useRef, useState} from "react";

// The account module (supabase-js, about 215 KB) loads only when needed. With no saved
// session under this key, the visitor is signed out and the module isn't loaded.
const SESSION_KEY = "domebreak.auth";

// Whether a session is saved. Returns true if storage can't be read, so the module loads
// as a safe default.
function hasStoredSession() {
    // The prerender has no storage, so it shows the signed-out nav, which is right for
    // every first visit.
    if (typeof window === "undefined") return false;
    try {
        return window.localStorage.getItem(SESSION_KEY) !== null;
    } catch {
        return true;
    }
}

export const AccountContext = createContext(null);

export function AccountProvider({children}) {
    const [session, setSession] = useState(null);
    const [profile, setProfile] = useState(null);
    const [stats, setStats] = useState(null);
    // With no saved session there's nothing to wait for, so the nav shows signed out at once.
    const [loading, setLoading] = useState(hasStoredSession);

    const modRef = useRef(null);
    const livingRef = useRef(null);
    const aliveRef = useRef(true);
    const offRef = useRef(null);
    // Counts profile loads and sign-outs, so a slow load can't put back an older player.
    const turnRef = useRef(0);

    // Loads the module and, the first time, listens for auth changes. All account actions go
    // through here, so the listener is ready before any sign-in.
    const ensureLive = useCallback(() => {
        livingRef.current ||= (async () => {
            let a;
            try {
                a = modRef.current ||= await import("../../services/accounts/AccountService.js");
            } catch (err) {
                // A failed load isn't kept, so the next account action tries again.
                livingRef.current = null;
                if (aliveRef.current) setLoading(false);
                throw err;
            }
            if (!aliveRef.current) return a;
            const hydrate = async (s) => {
                const turn = ++turnRef.current;
                if (!s) {
                    setProfile(null);
                    setStats(null);
                    return;
                }
                const [p, st] = await Promise.all([a.fetchProfile(), a.fetchStats()]);
                if (!aliveRef.current || turn !== turnRef.current) return;
                setProfile(p);
                setStats(st);
            };
            try {
                // The first check asks the auth server, not local storage, so an old or edited
                // token can't show the signed-in view.
                const s = await a.getUser();
                if (!aliveRef.current) return a;
                setSession(s);
                await hydrate(s);
                if (s) a.touch();
                // Keeps only the user, so the state has the same shape either way. Sign-out
                // sends null.
                offRef.current = a.onAuth(async (ns) => {
                    if (!aliveRef.current) return;
                    const user = ns?.user ?? null;
                    setSession(user);
                    await hydrate(user);
                });
            } catch {
                // If the account server fails, treat the visitor as signed out instead of loading
                // forever.
                if (aliveRef.current) setSession(null);
            } finally {
                if (aliveRef.current) setLoading(false);
            }
            return a;
        })();
        return livingRef.current;
    }, []);

    useEffect(() => {
        aliveRef.current = true;
        let id = null;
        // A visit carrying no stored session has already settled signed-out, so
        // the module is left unloaded until something asks for it.
        if (hasStoredSession()) {
            id =
                "requestIdleCallback" in window
                    ? window.requestIdleCallback(() => ensureLive(), {timeout: 2500})
                    : setTimeout(() => ensureLive(), 400);
        }
        // Notices a sign-in from another tab, so both tabs agree.
        const onStorage = (e) => {
            if (e.key === SESSION_KEY && e.newValue) ensureLive();
        };
        window.addEventListener("storage", onStorage);
        return () => {
            aliveRef.current = false;
            offRef.current?.();
            window.removeEventListener("storage", onStorage);
            if (id === null) return;
            if ("cancelIdleCallback" in window) window.cancelIdleCallback(id);
            else clearTimeout(id);
        };
    }, [ensureLive]);

    const value = {
        session,
        profile,
        stats,
        loading,
        signedIn: !!session,
        isAdmin: !!profile?.is_admin,
        listBeta: async () => (await ensureLive()).listBeta(),
        signIn: async (...a) => (await ensureLive()).signIn(...a),
        signUp: async (...a) => (await ensureLive()).signUp(...a),
        signOut: async () => {
            await (await ensureLive()).signOut();
            turnRef.current += 1;
            setSession(null);
            setProfile(null);
            setStats(null);
        },
    };
    return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
