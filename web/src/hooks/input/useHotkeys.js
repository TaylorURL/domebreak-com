import {useEffect} from "react";

// `handlers` maps a lowercase key (or "?") to a function. Keys are ignored while typing or
// holding a modifier, so browser shortcuts still work.
export function useHotkeys(handlers) {
    useEffect(() => {
        const onKey = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const t = e.target;
            if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
            const key = e.key === "?" ? "?" : e.key.toLowerCase();
            const fn = handlers[key];
            if (fn) {
                e.preventDefault();
                fn();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [handlers]);
}
