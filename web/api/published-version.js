// Passes on latest.json from the newest GitHub release with a time limit. A plain rewrite can hang,
// and the browser can't tell that apart from a lost connection.
const LATEST_URL = "https://github.com/TaylorURL/domebreak-com/releases/latest/download/latest.json";

// Enough time for a slow reply. Past it the host is down, and the page works fine without
// the version.
const TIMEOUT_MS = 3000;

export default async function handler(request, response) {
    // The desktop app reads this from another origin, so CORS is needed. Never cached, or
    // it could name an old release.
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Cache-Control", "public, max-age=0, must-revalidate");

    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    try {
        const upstream = await fetch(LATEST_URL, {cache: "no-store", signal: stop.signal});
        if (!upstream.ok) {
            response.status(502).json({error: "upstream", status: upstream.status});
            return;
        }
        response.status(200).json(await upstream.json());
    } catch {
        // Host down, too slow, or not JSON. A 503 lets the page hide the version and the
        // update check try again later.
        response.status(503).json({error: "unavailable"});
    } finally {
        clearTimeout(timer);
    }
}
