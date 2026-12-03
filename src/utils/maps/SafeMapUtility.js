// MapLibre throws when a style or layer isn't loaded yet, so map calls go through here.
// Returns `fallback` when the map is missing or the call throws.
export function safeMap(map, fn, fallback) {
    if (!map) return fallback;
    try {
        return fn(map);
    } catch {
        return fallback;
    }
}
