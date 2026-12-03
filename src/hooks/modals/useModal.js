import {useEffect, useRef} from "react";
import {useLatestRef} from "../lifecycle/useLatestRef.js";

// Keeps Tab inside a modal, closes it on Escape without reaching game hotkeys, and returns focus on close.
// Put the ref on a container with tabIndex={-1}.
const FOCUSABLE =
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function useModal(onClose, {autoFocus = true} = {}) {
    const ref = useRef(null);
    // Keep the latest onClose without re-running the focus effect (which would
    // drop and re-take focus every render).
    const onCloseRef = useLatestRef(onClose);

    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        const prev = document.activeElement;
        const visible = (el) => el.offsetParent !== null || el === document.activeElement;
        const focusables = () => [...node.querySelectorAll(FOCUSABLE)].filter(visible);

        if (autoFocus) {
            const f = focusables();
            (f[0] || node).focus?.();
        }

        const onKey = (e) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onCloseRef.current?.();
                return;
            }
            if (e.key !== "Tab") return;
            const f = focusables();
            if (!f.length) {
                e.preventDefault();
                node.focus?.();
                return;
            }
            const first = f[0],
                last = f[f.length - 1];
            const active = document.activeElement;
            if (e.shiftKey && (active === first || active === node)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && active === last) {
                e.preventDefault();
                first.focus();
            }
        };

        node.addEventListener("keydown", onKey);
        return () => {
            node.removeEventListener("keydown", onKey);
            if (prev && prev.focus) prev.focus();
        };
        // Intentionally run once per mount — onClose is read via ref.
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    return ref;
}
