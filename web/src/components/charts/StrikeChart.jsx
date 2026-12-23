import {shotUrl} from "../../utils/shots/ShotUtility.js";
import {useEffect, useRef, useState} from "react";
import {loadChartMarks} from "../../services/charts/ChartMarkService.js";
import {HERO_STEP, STEPS} from "../../constants/strikes/StrikeStepConstants.js";
import {
    compileChart,
    clearCrossing,
    fitCamera,
    paintFrame,
    paintGround,
    paintStrike,
    ringTargets,
} from "../../utils/strikes/StrikePainterUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const CHART_URL = "/assets/strike-chart.json";
const VIEWS = Object.fromEntries([HERO_STEP, ...STEPS].map((step) => [step.id, step]));
const viewAt = (step, progress, beside) => {
    const {view, phoneView = view, viewEnd} = VIEWS[step];
    const from = beside ? view : phoneView;
    const to = viewEnd ?? from;
    return from.map((edge, i) => edge + (to[i] - edge) * progress);
};
// The share of the way the camera and the rings move toward where they are going, per second.
const CAMERA_RATE = 5;
// More than two canvas pixels per screen pixel costs phones a lot and shows nothing.
const MAX_RATIO = 2;
// A frame after a long pause counts as one ordinary frame, so the clock never jumps.
const LONGEST_FRAME = 0.1;

// The same width at which the readouts grow and the chart moves beside the text.
const BESIDE = "(min-width: 64rem)";

const insetFor = (beside, height) =>
    beside
        ? {top: 64, right: 48, bottom: 178, left: 48}
        : {top: 26, right: 12, bottom: Math.min(84, height * 0.22), left: 12};

function startStage(canvas, chart, clock, onFrame) {
    const ctx = canvas.getContext("2d", {alpha: false});
    const ground = document.createElement("canvas");
    const groundCtx = ground.getContext("2d", {alpha: false});
    if (!ctx || !groundCtx) throw new Error("This browser cannot draw the chart.");
    let frame = null;
    let camera = null;
    let drawn = "";
    let rings = null;
    let last = 0;
    let handle = 0;
    let visible = true;
    let drawing = false;

    const measure = () => {
        const {clientWidth: width, clientHeight: height} = canvas;
        const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
        if (!width || !height) return;
        for (const surface of [canvas, ground]) {
            surface.width = Math.round(width * ratio);
            surface.height = Math.round(height * ratio);
        }
        const beside = window.matchMedia(BESIDE).matches;
        frame = {
            width,
            height,
            ratio,
            inset: insetFor(beside, height),
            edgeLabels: beside,
            siteLabels: beside,
            blocks: [],
        };
        camera = null;
        drawn = "";
        wake();
    };

    const draw = (now) => {
        handle = 0;
        if (!frame) return;
        const seconds = last ? Math.min(LONGEST_FRAME, (now - last) / 1000) : 1 / 60;
        last = now;
        drawing = true;
        let moving = clock.advance(seconds);
        drawing = false;

        // What lies over the chart, so nothing named is drawn under it.
        frame.blocks = [...canvas.closest("[data-chart]").querySelectorAll("[data-over]")]
            .filter((over) => over.offsetWidth)
            .map((over) => [over.offsetLeft, over.offsetTop, over.offsetWidth, over.offsetHeight]);

        const fitted = fitCamera(viewAt(clock.step, clock.progress, frame.edgeLabels), frame);
        const goal = VIEWS[clock.step].crossing ? clearCrossing(fitted, frame) : fitted;
        const share = clock.still || !camera ? 1 : 1 - Math.exp(-CAMERA_RATE * seconds);
        const from = camera ?? goal;
        camera = {
            x: from.x + (goal.x - from.x) * share,
            y: from.y + (goal.y - from.y) * share,
            scale: from.scale * Math.pow(goal.scale / from.scale, share),
        };
        const settled =
            Math.abs(goal.scale / camera.scale - 1) < 0.002 && Math.hypot(goal.x - camera.x, goal.y - camera.y) < 4;
        if (settled) camera = goal;
        else moving = true;

        const targets = ringTargets(clock.step, clock.progress, clock.still);
        const old = rings ?? targets;
        rings = {};
        for (const key of Object.keys(targets)) {
            rings[key] = old[key] + (targets[key] - old[key]) * share;
            if (Math.abs(targets[key] - rings[key]) > 0.005) moving = true;
            else rings[key] = targets[key];
        }

        const key = `${camera.x.toFixed(1)},${camera.y.toFixed(1)},${camera.scale.toFixed(5)}`;
        if (key !== drawn) {
            paintGround(groundCtx, chart, camera, frame);
            paintFrame(groundCtx, chart, camera, frame);
            drawn = key;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(ground, 0, 0);
        paintStrike(ctx, chart, camera, frame, clock.time, rings);
        onFrame(clock);

        // Marks that fade run on after the clock stops, but only the scroll moves time, so a still clock is a still chart.
        if (moving && visible) handle = requestAnimationFrame(draw);
        else last = 0;
    };
    const wake = () => {
        if (!handle && !drawing && visible) handle = requestAnimationFrame(draw);
    };

    const size = new ResizeObserver(measure);
    size.observe(canvas);
    const sight = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        wake();
    });
    sight.observe(canvas);
    window.addEventListener("scroll", wake, {passive: true});
    const unsubscribe = clock.subscribe(wake);
    measure();

    return () => {
        cancelAnimationFrame(handle);
        size.disconnect();
        sight.disconnect();
        window.removeEventListener("scroll", wake);
        unsubscribe();
    };
}

/**
 * The chart of the attack. The poster under it shows while the map loads, and stays if it cannot: no script, no canvas or
 * no connection.
 */
export default function StrikeChart({clock, onFrame, onReady, className}) {
    const ref = useRef(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let stop = null;
        (async () => {
            try {
                const response = await fetch(CHART_URL, {signal: controller.signal});
                if (!response.ok) throw new Error(`The chart file answered ${response.status}.`);
                const chart = compileChart(...(await Promise.all([response.json(), loadChartMarks()])));
                await Promise.race([
                    Promise.all([
                        document.fonts?.load('12px "Plex Mono"'),
                        document.fonts?.load('600 13px "Plex Condensed"'),
                    ]),
                    new Promise((resolve) => setTimeout(resolve, 1500)),
                ]);
                if (controller.signal.aborted) return;
                stop = startStage(ref.current, chart, clock, onFrame);
                setReady(true);
                onReady?.();
            } catch (error) {
                if (controller.signal.aborted) return;
                console.warn("The chart could not start:", error);
            }
        })();
        return () => {
            controller.abort();
            stop?.();
        };
    }, [clock, onFrame, onReady]);

    return (
        <div className={cn("overflow-hidden bg-sea", className)}>
            <picture>
                <source media={BESIDE} srcSet={shotUrl("strike-chart-wide")} />
                <img
                    src={shotUrl("strike-chart-phone")}
                    width="780"
                    height="776"
                    alt="Chart of three missiles crossing the Arctic from Russia toward Denver, with interceptors rising to meet them"
                    className="absolute inset-0 h-full w-full object-cover"
                    fetchPriority="low"
                    decoding="async"
                />
            </picture>
            <canvas
                ref={ref}
                aria-hidden
                className={cn(
                    "absolute inset-0 h-full w-full transition-opacity duration-[var(--dur-slow)] ease-out-db",
                    ready ? "opacity-100" : "opacity-0",
                )}
            />
        </div>
    );
}
