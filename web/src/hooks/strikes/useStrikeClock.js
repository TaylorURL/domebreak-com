import {useEffect, useState, useSyncExternalStore} from "react";
import {HERO_STEP, STEPS} from "../../constants/strikes/StrikeStepConstants.js";
import {createStrikeClock} from "../../utils/strikes/StrikeClockUtility.js";

const REDUCED = "(prefers-reduced-motion: reduce)";
const WIDE = "(min-width: 64rem)";

/**
 * The attack's clock, set by how far down the page the reader is. Steps are found by `data-step`; the reading line sits
 * a little below the middle of the text, which on a phone is the space under the chart.
 */
export function useStrikeClock(rootRef) {
    const [clock] = useState(createStrikeClock);

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const reduced = window.matchMedia(REDUCED);
        const wide = window.matchMedia(WIDE);
        const steps = STEPS.map(({id}) => [id, root.querySelector(`[data-step="${id}"]`)]);
        const chart = root.querySelector("[data-chart]");
        let queued = 0;

        const place = () => {
            queued = 0;
            const tall = window.innerHeight;
            const covered = wide.matches ? 0 : chart.offsetTop >= 0 ? chart.offsetHeight + 56 : 0;
            const line = covered + (tall - covered) * 0.55;
            let at = HERO_STEP.id;
            let progress = 0;
            for (const [id, element] of steps) {
                const box = element.getBoundingClientRect();
                if (box.top > line) break;
                at = id;
                progress = Math.min(1, (line - box.top) / box.height);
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
