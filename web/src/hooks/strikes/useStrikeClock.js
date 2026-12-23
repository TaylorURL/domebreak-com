import {useEffect, useState, useSyncExternalStore} from "react";
import {HERO_STEP, STEPS} from "../../constants/strikes/StrikeStepConstants.js";
import {createStrikeClock} from "../../utils/strikes/StrikeClockUtility.js";

const REDUCED = "(prefers-reduced-motion: reduce)";
const WIDE = "(min-width: 64rem)";

// How far down the clear space a step's top must rise to take over the chart.
const TAKES_OVER = 0.3;

/**
 * The attack's clock, set by how far down the page the reader is. Steps are found by `data-step`. A step takes over the
 * chart when its top is near the top of the clear space, which on a phone is the space under the chart. Its
 * clock holds at its first moment until it reaches the place its tab and links land it, then runs until the next step.
 */
export function useStrikeClock(rootRef) {
    const [clock] = useState(createStrikeClock);

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const reduced = window.matchMedia(REDUCED);
        const wide = window.matchMedia(WIDE);
        const steps = STEPS.map(({id}) => [id, root.querySelector(`[data-step="${id}"]`)]);
        let queued = 0;

        const place = () => {
            queued = 0;
            const lands = parseFloat(getComputedStyle(steps[0][1]).scrollMarginTop);
            const clear = window.innerHeight - lands;
            const line = lands + clear * TAKES_OVER;
            let at = HERO_STEP.id;
            let progress = 0;
            for (const [id, element] of steps) {
                const box = element.getBoundingClientRect();
                if (box.top > line) break;
                at = id;
                // The last step has no next one, so its clock runs until the chart starts to leave.
                const last = id === STEPS.at(-1).id;
                const run = box.height - (!last ? line - lands : wide.matches ? clear : clear * 0.4);
                // A landing can be a pixel or two out, which must not move the clock.
                progress = Math.min(1, Math.max(0, lands - box.top - 2) / Math.max(1, run));
            }
            clock.place(at, progress);
        };
        const onScroll = () => {
            if (!queued) queued = requestAnimationFrame(place);
        };
        const onMotion = () => {
            clock.setStill(reduced.matches);
            place();
        };

        onMotion();
        window.addEventListener("scroll", onScroll, {passive: true});
        window.addEventListener("resize", onScroll);
        reduced.addEventListener?.("change", onMotion);
        return () => {
            cancelAnimationFrame(queued);
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
            reduced.removeEventListener?.("change", onMotion);
        };
    }, [clock, rootRef]);

    return clock;
}

/** The clock as the readouts show it: whole seconds, the current step and whether it is running. */
export function useClockReading(clock) {
    return useSyncExternalStore(clock.subscribe, clock.read, clock.read);
}
