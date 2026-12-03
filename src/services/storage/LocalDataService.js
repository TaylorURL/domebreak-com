// Callers only use localStorage. On desktop, window.dbLocal loads a data folder into it at
// startup and copies writes back, so the folder is the lasting copy.

const bridge = typeof window !== "undefined" ? window.dbLocal : undefined;

// Seed localStorage from the on-disk store. Must complete before first render
// so saves/settings/auth read their persisted values. No-op in the browser.
export async function hydrateLocalData() {
    if (!bridge) return;
    try {
        const all = await bridge.list();
        for (const [k, v] of Object.entries(all)) {
            if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
        }
    } catch {
        /* disk store unreadable — run on cache alone */
    }
}

// Mirror one localStorage key to the data folder (fire and forget).
export function persistKey(key) {
    if (!bridge) return;
    const v = localStorage.getItem(key);
    if (v == null) bridge.del(key);
    else bridge.set(key, v);
}

export function removeKey(key) {
    localStorage.removeItem(key);
    if (bridge) bridge.del(key);
}
