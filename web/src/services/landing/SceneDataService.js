// Loads the hero scene's city dots and country colors. A load that gets cancelled is retried. Returns a function
// that stops it.
export function loadSceneData({onCities, onColors}) {
    let alive = true;
    let controller = null;
    // An AbortController lets a cancel be told apart from a failed load. A retry asks only
    // for files still in `pending`.
    const pending = new Map([
        ["/data/cities.json", onCities],
        ["/assets/colors.json", onColors],
    ]);

    const load = () => {
        if (!alive || controller || !pending.size) return;
        const own = new AbortController();
        controller = own;
        let open = pending.size;
        const settle = () => {
            open -= 1;
            if (open === 0 && controller === own) controller = null;
        };
        for (const [url, apply] of [...pending]) {
            fetch(url, {signal: own.signal})
                .then((r) => r.json())
                .then((d) => {
                    pending.delete(url);
                    if (alive) apply(d);
                })
                .catch(() => {
                    // Cancelled, or the file is unreachable — the scene draws
                    // without it rather than holding the hero back.
                })
                .finally(settle);
        }
    };

    const stop = () => {
        if (!controller) return;
        controller.abort();
        controller = null;
    };

    // Safari drops requests when the page is hidden, so cancel first and retry on return.
    const onVisibility = () => {
        if (document.visibilityState === "hidden") stop();
        else load();
    };

    load();
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
        alive = false;
        stop();
        window.removeEventListener("pagehide", stop);
        document.removeEventListener("visibilitychange", onVisibility);
    };
}
