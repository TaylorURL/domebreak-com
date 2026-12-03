// `dt` is 0 on the first frame and after a resume. Frames closer than `minDtMs` are skipped,
// and the loop pauses while the tab is hidden unless `pauseWhenHidden` is false.
export function startPausableRaf(frame, options = {}) {
    const {minDtMs = 0, pauseWhenHidden = true} = options;
    let raf = 0;
    let running = true;
    let last = 0;
    const step = (t) => {
        if (!running) return;
        raf = requestAnimationFrame(step);
        const dt = last ? t - last : 0;
        if (minDtMs > 0 && dt < minDtMs) return;
        last = t;
        frame(t, dt);
    };
    const onVisibility = () => {
        const shouldRun = !document.hidden;
        if (shouldRun === running) return;
        running = shouldRun;
        if (running) {
            last = 0;
            raf = requestAnimationFrame(step);
        } else if (raf) {
            cancelAnimationFrame(raf);
            raf = 0;
        }
    };
    if (pauseWhenHidden) document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(step);
    return () => {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        if (pauseWhenHidden) document.removeEventListener("visibilitychange", onVisibility);
    };
}

// Every decorative animation checks this. Without `matchMedia`, as in tests,
// it means no preference.
export function prefersReducedMotion() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
