import {useEffect, useState} from "react";
import {isUpdateAvailable} from "../../utils/versions/VersionUtility.js";

// Checks the released version and tells UpdateOverlay when this build is behind. The match host's hello
// check is what actually blocks an old client from a match.
const CLIENT_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : null;
const UPDATE_URL = import.meta.env.VITE_UPDATE_URL || "https://domebreak.com/version.json";
const CHECK_INTERVAL_MS = 15 * 60_000;
// A stuck download host holds the request open, so give up after this long rather than stacking
// hung checks.
const CHECK_TIMEOUT_MS = 10_000;

export default function useUpdateCheck() {
    const [latestVersion, setLatestVersion] = useState(null);
    useEffect(() => {
        // Dev builds churn versions meaninglessly — never nag there.
        if (!CLIENT_VERSION || import.meta.env.DEV) return;
        let live = true;
        let inFlight = null;
        const check = async () => {
            const own = new AbortController();
            inFlight = own;
            const timer = setTimeout(() => own.abort(), CHECK_TIMEOUT_MS);
            try {
                const res = await fetch(UPDATE_URL, {cache: "no-store", signal: own.signal});
                if (!res.ok) return;
                const {version} = await res.json();
                if (live && typeof version === "string") setLatestVersion(version);
            } catch {
                // On failure, try again next time; a missed check only skips a prompt.
            } finally {
                clearTimeout(timer);
                if (inFlight === own) inFlight = null;
            }
        };
        check();
        const t = setInterval(check, CHECK_INTERVAL_MS);
        return () => {
            live = false;
            clearInterval(t);
            if (inFlight) inFlight.abort();
        };
    }, []);
    return {
        currentVersion: CLIENT_VERSION,
        latestVersion,
        updateAvailable: !!(CLIENT_VERSION && latestVersion && isUpdateAvailable(CLIENT_VERSION, latestVersion)),
    };
}
