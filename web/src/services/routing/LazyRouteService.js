import {lazy} from "react";

// A new deploy removes the old page files. A failed load is retried, then reloads once if
// a newer build is live, and otherwise shows an error.

const RELOADED_KEY = "db:chunk-reloaded";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The module script an HTML document boots from. Vite writes exactly one, and
// its file name carries the hash of the build that produced it.
export function entryScriptSrc(html) {
    for (const tag of String(html || "").match(/<script\b[^>]*>/gi) || []) {
        if (!/type\s*=\s*["']module["']/i.test(tag)) continue;
        const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag);
        if (src) return src[1];
    }
    return null;
}

function runningEntryScriptSrc(doc) {
    const el = doc && doc.querySelector ? doc.querySelector('script[type="module"][src]') : null;
    return el ? el.getAttribute("src") : null;
}

// Whether the server has a newer build. Returns false when unsure, so it only reloads
// when there's something new.
export async function buildHasMoved({fetchImpl, doc} = {}) {
    const request = fetchImpl || (typeof fetch === "function" ? fetch : null);
    const document_ = doc || (typeof document !== "undefined" ? document : null);
    const running = runningEntryScriptSrc(document_);
    if (!request || !running) return false;
    try {
        const res = await request("/", {cache: "no-store"});
        if (!res.ok) return false;
        const served = entryScriptSrc(await res.text());
        return Boolean(served) && served !== running;
    } catch {
        return false;
    }
}

export async function importWithRetry(load, {attempts = 3, delay = 350, sleep = wait} = {}) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
        try {
            return await load();
        } catch (err) {
            lastError = err;
            if (attempt < attempts - 1) await sleep(delay * (attempt + 1));
        }
    }
    throw lastError;
}

// Only one reload per visit, so it can't loop. If storage fails, it doesn't reload.
function reloadOnce() {
    try {
        if (window.sessionStorage.getItem(RELOADED_KEY)) return false;
        window.sessionStorage.setItem(RELOADED_KEY, "1");
    } catch {
        return false;
    }
    window.location.reload();
    return true;
}

export default function lazyRoute(load) {
    return lazy(async () => {
        try {
            return await importWithRetry(load);
        } catch (err) {
            if ((await buildHasMoved()) && reloadOnce()) {
                // The page is reloading; never resolving keeps the placeholder up so
                // no error flashes.
                return new Promise(() => {});
            }
            throw err;
        }
    });
}
