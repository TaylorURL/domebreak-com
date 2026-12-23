const LARGEST_PAINT = "largest-contentful-paint";

/**
 * Runs `cb` once, after the page has loaded, its largest paint is done and the browser is idle, so the
 * globe never slows the main content. Safari has no largest-paint event, so there it waits for load only.
 *
 * @param {() => void} cb
 * @returns {() => void} Cancels the wait.
 */
export function whenSceneCanStart(cb) {
    let done = false;
    // Kept so cleanup can cancel a callback that is already scheduled.
    let idle = null;
    let timer = null;
    let observer = null;
    let loaded = document.readyState === "complete";
    let painted = !window.PerformanceObserver?.supportedEntryTypes?.includes(LARGEST_PAINT);
    const run = () => {
        if (done) return;
        done = true;
        cb();
    };
    const schedule = () => {
        if (done || !loaded || !painted || idle !== null || timer !== null) return;
        if ("requestIdleCallback" in window) idle = window.requestIdleCallback(run, {timeout: 1800});
        else timer = setTimeout(run, 400);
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
            observer = null;
            schedule();
        });
        // Buffered, because the prerendered page's largest paint comes before this code runs.
        observer.observe({type: LARGEST_PAINT, buffered: true});
    }
    schedule();
    return () => {
        done = true;
        window.removeEventListener("load", onLoad);
        observer?.disconnect();
        if (idle !== null && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
        if (timer !== null) clearTimeout(timer);
    };
}
