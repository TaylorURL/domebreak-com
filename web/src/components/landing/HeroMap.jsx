import {lazy, Suspense, useEffect, useState} from "react";
import {useReducedMotion} from "motion/react";
import {canAffordScene} from "../../utils/landing/SceneBudgetUtility.js";

// The map loads after the page is idle and fades in once its first tiles draw. Slow
// devices skip it entirely (SceneBudgetUtility.js), since drawing it would slow the page.
const TILES_BASE = "https://pc9hvrpdxxi66b3t.public.blob.vercel-storage.com";
const MIN_HOLD_MS = 1400;
const FALLBACK_MS = 9000;

const HeroDefenseScene = lazy(() => import("./HeroDefenseScene.jsx"));

const LARGEST_PAINT = "largest-contentful-paint";

// Waits for page load and the largest paint, so the map doesn't slow the main content.
// Safari has no largest-paint event, so it waits for load only.
function whenSceneCanStart(cb) {
    if (typeof window === "undefined") return () => {};
    let done = false;
    // Kept so cleanup can cancel a callback that is already scheduled, not just the listeners.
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
        // Buffered: the largest paint of a document that ships its own markup is
        // reported before this component exists to ask about it.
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

export default function HeroMap() {
    const reduce = useReducedMotion();
    const [mount, setMount] = useState(false);
    const [tilesReady, setTilesReady] = useState(false);
    const [minElapsed, setMinElapsed] = useState(false);
    const [fallback, setFallback] = useState(false);

    useEffect(() => {
        const t1 = setTimeout(() => setMinElapsed(true), MIN_HOLD_MS);
        const t2 = setTimeout(() => setFallback(true), FALLBACK_MS);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, []);

    // The tile CDN WorldMap uses, set before the scene mounts. Mounts only once the page is
    // idle, and only on devices that can handle it.
    useEffect(() => {
        if (typeof window !== "undefined") window.__DB_TILES_BASE__ = TILES_BASE;
        const cancel = whenSceneCanStart(() => {
            if (!canAffordScene()) return;
            setMount(true);
        });
        return cancel;
    }, []);

    const reveal = (tilesReady && minElapsed) || fallback;
    // Reduced motion fades in without the scale drift.
    const enter = reduce
        ? reveal
            ? "opacity-100"
            : "opacity-0"
        : reveal
          ? "scale-100 opacity-100"
          : "scale-[1.06] opacity-0";

    return (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
            {mount && (
                <Suspense fallback={null}>
                    <div
                        className={`absolute inset-0 origin-center transition-[opacity,transform] duration-[1500ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${enter}`}
                    >
                        <HeroDefenseScene still={reduce} onReady={() => setTilesReady(true)} />
                    </div>
                </Suspense>
            )}
        </div>
    );
}
