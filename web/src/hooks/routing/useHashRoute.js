import {useEffect, useState} from "react";

// The prerender has no window, so it uses the empty hash, which is the home page.
function currentHash() {
    return typeof window === "undefined" ? "" : window.location.hash;
}

// A tiny hash router, since the site is one page and doesn't need a full router. Returns
// the current hash and a `navigate` function.
export function useHashRoute() {
    const [hash, setHash] = useState(currentHash);

    useEffect(() => {
        const onHash = () => setHash(window.location.hash);
        window.addEventListener("hashchange", onHash);
        return () => window.removeEventListener("hashchange", onHash);
    }, []);

    // Setting the hash adds a history entry, so Back and Forward work.
    function navigate(target) {
        if (target === window.location.hash) return;
        window.location.hash = target;
    }

    return [hash, navigate];
}

// Home is no hash, an in-page anchor like #play, #/ or #/home. index.html makes the same
// check before the JS loads.
export function isHomeRoute(hash = currentHash()) {
    return !hash.startsWith("#/") || /^#\/(home\/?)?$/.test(hash);
}

// True while any wiki route is active — the App uses this to swap the shell for
// the Wiki page. Accepts either the raw hash or nothing (reads window).
export function isWikiRoute(hash = currentHash()) {
    return hash.startsWith("#/wiki");
}

export function isDownloadRoute(hash = currentHash()) {
    return hash.startsWith("#/download");
}

export function isAdminRoute(hash = currentHash()) {
    return hash.startsWith("#/admin");
}

export function isPrivacyRoute(hash = currentHash()) {
    return hash.startsWith("#/privacy");
}

export function isTermsRoute(hash = currentHash()) {
    return hash.startsWith("#/terms");
}

export function isContactRoute(hash = currentHash()) {
    return hash.startsWith("#/contact");
}
