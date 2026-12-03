import {useEffect, useState} from "react";

// Served by /api/published-version from the download host's latest.json. The game's
// useUpdateCheck.js reads the same URL.
const VERSION_URL = "/version.json";

// A time limit here too, so the page doesn't wait long for text it can do without.
const TIMEOUT_MS = 5000;

// Phones often drop requests, so retry a few times with growing gaps, then stop.
const RETRY_DELAYS_MS = [2000, 8000, 30000];

// The version players can install now, or null until known. It's not the site's build
// version, which can be ahead of the released installers.
export default function useReleaseVersion() {
    const [version, setVersion] = useState(null);
    useEffect(() => {
        let live = true;
        let resolved = false;
        let controller = null;
        let paused = false;
        let attempt = 0;
        let retry = null;

        const schedule = () => {
            if (!live || resolved || paused || retry !== null) return;
            const delay = RETRY_DELAYS_MS[attempt];
            if (delay === undefined) return;
            attempt += 1;
            retry = setTimeout(() => {
                retry = null;
                load();
            }, delay);
        };

        const load = async () => {
            if (!live || resolved || controller) return;
            // An AbortController lets a cancel be told apart from a host that is down.
            const own = new AbortController();
            controller = own;
            const timer = setTimeout(() => own.abort(), TIMEOUT_MS);
            try {
                const res = await fetch(VERSION_URL, {
                    cache: "no-store",
                    signal: own.signal,
                    // Tells the error reporter in web/index.html to skip this request,
                    // since a failure here is harmless and retried.
                    reportFailures: false,
                });
                if (!res.ok) {
                    schedule();
                    return;
                }
                const data = await res.json();
                if (!live) return;
                if (typeof data?.version === "string") {
                    resolved = true;
                    setVersion(data.version);
                } else {
                    schedule();
                }
            } catch {
                // Host down or too slow: show no version, and the retry tries again.
                schedule();
            } finally {
                clearTimeout(timer);
                if (controller === own) controller = null;
            }
        };

        const stop = () => {
            if (retry !== null) {
                clearTimeout(retry);
                retry = null;
            }
            if (!controller) return;
            paused = true;
            controller.abort();
            controller = null;
        };

        // Safari drops requests when the page is hidden, so cancel first and retry on return.
        const onVisibility = () => {
            if (document.visibilityState === "hidden") stop();
            else if (live) {
                paused = false;
                load();
            }
        };

        load();
        window.addEventListener("pagehide", stop);
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            live = false;
            stop();
            window.removeEventListener("pagehide", stop);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, []);
    return version;
}
