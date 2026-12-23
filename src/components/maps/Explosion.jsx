// A burst on its own small canvas, styled inline so it looks the same wherever it is mounted. It plays for its kind's
// `life` in BURSTS; whoever mounts it takes it away after that.
import {useEffect, useRef} from "react";
import {prefersReducedMotion, startPausableRaf} from "../../services/animation/AnimationFrameService.js";
import {BURSTS, paintBurst} from "../../utils/effects/BurstPaintUtility.js";

// The frame shown on its own when motion is reduced: the shock front open, the fire still lit.
const STILL_AT = 0.3;
const MAX_DPR = 2;

let nextSeed = 1;

// `aim` is the way a hypersonic round was flying, in radians clockwise from north.
export default function Explosion({kind = "hit", aim}) {
    const ref = useRef(null);
    const {up, out, life} = BURSTS[kind] || BURSTS.hit;

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext?.("2d");
        if (!ctx) return undefined;
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const seed = nextSeed++;
        canvas.width = Math.round(out * 2 * dpr);
        canvas.height = Math.round((up + out) * dpr);
        const paint = (t) => {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.setTransform(dpr, 0, 0, dpr, out * dpr, up * dpr);
            if (t < 1) paintBurst(ctx, kind, t, seed, aim);
        };
        if (prefersReducedMotion() || document.documentElement.dataset.reduceMotion) {
            paint(STILL_AT);
            return undefined;
        }
        const t0 = performance.now();
        paint(0.02);
        const stop = startPausableRaf(() => {
            const t = (performance.now() - t0) / life;
            paint(t);
            if (t >= 1) stop();
        });
        return stop;
    }, [kind, aim, up, out, life]);

    return (
        <div
            aria-hidden="true"
            style={{position: "relative", width: 0, height: 0, scale: "var(--db-fx-scale, 1)", pointerEvents: "none"}}
        >
            <canvas ref={ref} style={{position: "absolute", left: -out, top: -up, width: out * 2, height: up + out}} />
        </div>
    );
}
