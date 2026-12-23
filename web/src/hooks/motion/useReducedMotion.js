import {useSyncExternalStore} from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange) {
    const query = window.matchMedia(QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

// Whether the visitor asked for less motion. The prerender has no window, so it answers no.
export function useReducedMotion() {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(QUERY).matches,
        () => false,
    );
}
