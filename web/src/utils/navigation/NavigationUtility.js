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
