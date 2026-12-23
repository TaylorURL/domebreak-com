import {useCallback, useSyncExternalStore} from "react";

// Whether a CSS media query matches now, re-rendering when that changes.
export function useMediaQuery(query) {
    const subscribe = useCallback(
        (changed) => {
            const list = window.matchMedia(query);
            list.addEventListener("change", changed);
            return () => list.removeEventListener("change", changed);
        },
        [query],
    );
    return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
