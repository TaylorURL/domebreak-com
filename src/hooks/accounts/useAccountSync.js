// Keeps the sign-in state, profile and stats in step with the server.
import {useEffect, useRef} from "react";
/* eslint-disable react-hooks/exhaustive-deps */
import {
    fetchAvatar,
    fetchProfile,
    fetchStats,
    getUser,
    onAuth,
    setAvatar,
    touch,
} from "../../services/accounts/AccountService.js";

// Dev-only login skip for local single-player testing: set localStorage 'db-dev-noauth' to '1' and reload.
// Production builds drop it, and online play still needs a real login.
const DEV_NOAUTH =
    import.meta.env.DEV && typeof localStorage !== "undefined" && localStorage.getItem("db-dev-noauth") === "1";

export function useAccountSync({authStatus, setAuthStatus, setAccountProfile, setAccountStats, screen}) {
    // Goes up when a sign-in ends, so a slow reply for one account is never shown on the next.
    const signInRef = useRef(0);

    // getUser() checks a saved login with the server on reload; onAuth handles signing in or out while
    // the app is open.
    useEffect(() => {
        if (DEV_NOAUTH) {
            setAuthStatus("signedIn");
            setAccountProfile({username: "DevTester", iso: "US", created_at: new Date().toISOString()});
            return;
        }
        let alive = true;
        getUser().then((s) => {
            if (alive) setAuthStatus(s ? "signedIn" : "signedOut");
        });
        const unsub = onAuth((s) => {
            setAuthStatus(s ? "signedIn" : "signedOut");
            if (!s) {
                setAccountProfile(null);
                setAccountStats(null);
            }
        });
        return () => {
            alive = false;
            unsub();
        };
    }, []);

    // Fresh profile/stats on every sign-in, and a stats refresh whenever the
    // player lands back on the menu (so post-game numbers are current).
    useEffect(() => {
        if (authStatus !== "signedIn" || DEV_NOAUTH) return;
        const signIn = signInRef.current;
        touch(); // fire-and-forget last_login stamp
        // allSettled, so a failed avatar fetch never stops the username from showing.
        Promise.allSettled([fetchProfile(), fetchAvatar()]).then(([pr, av]) => {
            if (signIn !== signInRef.current) return;
            const prof = pr.status === "fulfilled" ? pr.value : null;
            const avatar = av.status === "fulfilled" ? av.value : null;
            setAccountProfile(prof ? {...prof, avatar} : prof);
        });
        fetchStats().then((stats) => {
            if (stats && signIn === signInRef.current) setAccountStats(stats);
        });
        return () => {
            signInRef.current += 1;
        };
    }, [authStatus]);

    // Set/clear the profile picture, then reflect it locally (optimistic — the
    // server write already succeeded before this resolves).
    const changeAvatar = async (name) => {
        const {error} = await setAvatar(name);
        if (!error) setAccountProfile((p) => (p ? {...p, avatar: name} : p));
    };

    useEffect(() => {
        if (authStatus !== "signedIn" || screen !== "menu") return;
        const signIn = signInRef.current;
        fetchStats().then((stats) => {
            if (stats && signIn === signInRef.current) setAccountStats(stats);
        });
    }, [authStatus, screen]);

    return changeAvatar;
}
