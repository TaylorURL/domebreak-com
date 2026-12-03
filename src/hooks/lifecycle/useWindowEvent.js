import {useEffect} from "react";

// Adds window or document listeners and removes them on cleanup. It re-subscribes whenever the handler
// changes, so callers that want one subscription pass a stable handler.
export function useWindowEvent(type, handler, options = {}) {
    const {capture = false, enabled = true, target = "window"} = options;
    useEffect(() => {
        if (!enabled) return undefined;
        const el = target === "document" ? document : window;
        const types = Array.isArray(type) ? type : [type];
        for (const t of types) el.addEventListener(t, handler, capture);
        return () => {
            for (const t of types) el.removeEventListener(t, handler, capture);
        };
    }, [type, handler, capture, enabled, target]);
}
