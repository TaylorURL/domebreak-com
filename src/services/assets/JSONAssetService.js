// Any failure gives `null`, so callers treat a missing file as no data instead of an error.

const memo = new Map();

// `cache: true` shares one download between callers. A failed load is dropped, so the next call
// tries again. A later caller's `opts.signal` can't cancel a cached load.
export async function loadJsonAsset(path, opts = {}) {
    const {signal, cache = false} = opts;
    if (cache && memo.has(path)) return memo.get(path);
    const p = (async () => {
        try {
            const r = await fetch(path, signal ? {signal} : undefined);
            if (!r.ok) return null;
            return await r.json();
        } catch {
            return null;
        }
    })();
    if (cache) {
        memo.set(path, p);
        p.then((data) => {
            if (data === null) memo.delete(path);
        });
    }
    return p;
}
