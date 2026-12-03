import {useEffect} from "react";

// An effect that gets a token marked cancelled on unmount, with an AbortSignal, so async work can stop.
// It may return a cleanup function or a promise; a promise's result is ignored.
export function useCancellableEffect(effect, deps) {
    useEffect(() => {
        const controller = new AbortController();
        const token = {cancelled: false, signal: controller.signal};
        const teardown = effect(token);
        return () => {
            token.cancelled = true;
            controller.abort();
            if (typeof teardown === "function") teardown();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
}
