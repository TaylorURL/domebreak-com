// An explosion on its own small canvas, styled inline so it looks the same wherever it is mounted. It must
// finish within the 850ms after which GameView and AttractSim remove it.
import {useEffect, useRef} from "react";
import {prefersReducedMotion, startPausableRaf} from "../../services/animation/AnimationFrameService.js";
import {BURST_REACH, BURSTS, paintBurst} from "../../utils/effects/BurstPaintUtility.js";

const LIFE_MS = 820;
// The frame shown on its own when motion is reduced: the shockwave open, the fireball still lit.
const STILL_AT = 0.26;
const MAX_DPR = 2;

let nextSeed = 1;

export default function Explosion({kind = "hit"}) {
    const ref = useRef(null);
    const half = Math.ceil((BURSTS[kind] || BURSTS.hit).r * BURST_REACH);

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext?.("2d");
        if (!ctx) return undefined;
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const seed = nextSeed++;
        canvas.width = canvas.height = Math.round(half * 2 * dpr);
        const paint = (t) => {
            ctx.setTransform(dpr, 0, 0, dpr, half * dpr, half * dpr);
            ctx.clearRect(-half, -half, half * 2, half * 2);
            if (t < 1) paintBurst(ctx, kind, t, seed);
        };
        if (prefersReducedMotion() || document.documentElement.dataset.reduceMotion) {
            paint(STILL_AT);
            return undefined;
        }
        const t0 = performance.now();
        paint(0.02);
        const stop = startPausableRaf(() => {
            const t = (performance.now() - t0) / LIFE_MS;
            paint(t);
            if (t >= 1) stop();
        });
        return stop;
    }, [kind, half]);

    return (
        <div
            aria-hidden="true"
            style={{position: "relative", width: 0, height: 0, scale: "var(--db-fx-scale, 1)", pointerEvents: "none"}}
        >
            <canvas
                ref={ref}
                style={{position: "absolute", left: -half, top: -half, width: half * 2, height: half * 2}}
            />
        </div>
    );
}
