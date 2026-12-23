const LARGEST_PAINT = "largest-contentful-paint";

// Calls back once the page has loaded, drawn its largest piece and gone idle, so nothing heavy
// competes with the content. Safari doesn't report the largest paint, so it waits for load only.
// Returns a function that cancels it.
export function whenPageSettles(run) {
    let done = false;
    let idle = null;
    let timer = null;
    let observer = null;
    let loaded = document.readyState === "complete";
    let painted = !window.PerformanceObserver?.supportedEntryTypes?.includes(LARGEST_PAINT);
    const fire = () => {
        if (done) return;
        done = true;
        run();
    };
    const schedule = () => {
        if (done || !loaded || !painted || idle !== null || timer !== null) return;
        if ("requestIdleCallback" in window) idle = window.requestIdleCallback(fire, {timeout: 1800});
        else timer = setTimeout(fire, 400);
    };
    const onLoad = () => {
        loaded = true;
        schedule();
    };
    if (!loaded) window.addEventListener("load", onLoad, {once: true});
    if (!painted) {
        observer = new PerformanceObserver(() => {
            painted = true;
            observer.disconnect();
            schedule();
        });
        observer.observe({type: LARGEST_PAINT, buffered: true});
    }
    schedule();
    return () => {
        done = true;
        window.removeEventListener("load", onLoad);
        observer?.disconnect();
        if (idle !== null) window.cancelIdleCallback(idle);
        if (timer !== null) clearTimeout(timer);
    };
}
