import {useLayoutEffect} from "react";

/**
 * Lands a visit that opens on an in-page address, such as /#play, on its section. The browser scrolls before React has
 * drawn the page, and fonts and pictures then move it, so this holds the section in place until the visitor takes over.
 */
export function useAnchorLanding() {
    useLayoutEffect(() => {
        const id = decodeURIComponent(window.location.hash.slice(1));
        const section = id && !id.startsWith("/") ? document.getElementById(id) : null;
        if (!section) return;
        const land = () => section.scrollIntoView({behavior: "instant", block: "start"});
        const resized = new ResizeObserver(land);
        const inputs = ["wheel", "touchstart", "pointerdown", "keydown"];
        const release = () => {
            resized.disconnect();
            window.removeEventListener("load", land);
            for (const name of inputs) window.removeEventListener(name, release);
        };
        land();
        resized.observe(document.body);
        window.addEventListener("load", land);
        for (const name of inputs) window.addEventListener(name, release, {passive: true});
        return release;
    }, []);
}
