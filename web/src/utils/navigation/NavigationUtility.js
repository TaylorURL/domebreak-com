// Shared navigation targets + scroll helpers, used by the nav, hotkeys and the
// shortcuts overlay so they never drift out of sync.
export function scrollToId(id) {
    // Hash-routed targets don't scroll.
    if (id === "wiki") {
        openWiki();
        return;
    }
    if (id === "download") {
        openDownload();
        return;
    }
    // Scroll targets live on the home page, so go back there first from any other page.
    const leavingRoute = window.location.hash.startsWith("#/");
    if (leavingRoute) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
    if (id === "top") {
        window.scrollTo({top: 0, behavior: leavingRoute ? "auto" : "smooth"});
        return;
    }
    // Right after leaving another page, the home page isn't drawn yet, so wait one frame.
    const scroll = () => document.getElementById(id)?.scrollIntoView({behavior: "smooth", block: "start"});
    if (leavingRoute) {
        requestAnimationFrame(() => requestAnimationFrame(scroll));
    } else {
        scroll();
    }
}

// For a link to the page already open: the address does not change, so the browser would do nothing.
export function toTopIfHere(event) {
    if (event.currentTarget.getAttribute("href") === window.location.hash) window.scrollTo({top: 0});
}

// Push the hash router to the Wiki. Kept separate so both the nav and the "u"
// hotkey use one call site.
function openWiki() {
    if (!window.location.hash.startsWith("#/wiki")) {
        window.location.hash = "#/wiki";
    }
    window.scrollTo({top: 0, behavior: "auto"});
}

function openDownload() {
    if (!window.location.hash.startsWith("#/download")) {
        window.location.hash = "#/download";
    }
    window.scrollTo({top: 0, behavior: "auto"});
}

// key → { label, target, hint (display key) }
export const SHORTCUTS = [
    {key: "g", label: "Top", target: "top", hint: "G"},
    {key: "b", label: "How a Match Works", target: "features", hint: "B"},
    {key: "p", label: "Play Free", target: "play", hint: "P"},
    {key: "u", label: "Wiki", target: "wiki", hint: "U"},
    {key: "d", label: "Download", target: "download", hint: "D"},
];
