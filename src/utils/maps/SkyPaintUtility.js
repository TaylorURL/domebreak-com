// Canvas strokes for SkyLayer: smoke trails, laser beams and gun tracers.

// The trail's three bands, nose to tail, as multiples of its width: the smoke widens toward the tail and
// the bright core narrows.
const VAPOR_BAND_W = [0.62, 2.4, 4.17];
const CORE_BAND_W = [0.92, 0.58, 0.25];
// Interceptor ink. Plain hex because it is a canvas color written every frame.
export const INT_TRAIL = "#9ecbff";
// Directed-energy beam: a white-hot core inside a pale-blue bolt, the same ink
// the darts fly in.
const BEAM_CORE = "#ffffff";
const BEAM_GLOW = "#9ecbff";

// #rgb / #rrggbb -> "rgba(r,g,b,a)". Trail colors in the warhead registry are
// all 6-digit hex; the 3-digit branch is just belt-and-suspenders.
function rgba(hex, a) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// Draws one trail from tail to nose (null marks a gap behind the globe): wide smoke, then a bright core.
// Three bands instead of a smooth taper keep it to three strokes; parts off screen aren't drawn.
export function drawTrail(ctx, pts, core, smoke, width, cw, ch, vapor, taper, coreAlpha, vaporAlpha) {
    const last = pts.length - 1;
    if (last < 1) return;
    let run = [];
    let visible = false;
    let band = taper ? 2 : 1;
    const flush = () => {
        if (run.length >= 2 && visible) {
            ctx.beginPath();
            ctx.moveTo(run[0][0], run[0][1]);
            for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
            if (vapor) {
                ctx.globalAlpha = vaporAlpha[band];
                ctx.strokeStyle = smoke;
                ctx.lineWidth = width * VAPOR_BAND_W[band];
                ctx.stroke();
            }
            ctx.globalAlpha = coreAlpha[band];
            ctx.strokeStyle = core;
            ctx.lineWidth = Math.max(0.5, width * CORE_BAND_W[band]);
            ctx.stroke();
        }
        run = [];
        visible = false;
    };
    // Checked per segment, not per point: zoomed in, a segment can cross the screen with both ends off it.
    const sees = (a, b) =>
        Math.min(a[0], b[0]) < cw + 60 &&
        Math.max(a[0], b[0]) > -60 &&
        Math.min(a[1], b[1]) < ch + 60 &&
        Math.max(a[1], b[1]) > -60;
    let prev = null;
    for (let i = 0; i <= last; i++) {
        const p = pts[i];
        if (!p) {
            flush();
            prev = null;
            continue;
        }
        // 0 is the tail sample and `last` the nose, so the band index counts down.
        const b = taper ? 2 - Math.min(2, Math.floor((i / last) * 3)) : 1;
        if (prev && !visible && sees(prev, p)) visible = true;
        else if (!prev && !visible && sees(p, p)) visible = true;
        if (b !== band) {
            run.push(p); // close this band on the boundary point
            flush();
            band = b;
            visible = false; // the next band re-earns its own visibility
        }
        run.push(p);
        prev = p;
    }
    flush();
}

// A flickering laser beam. Only for looks, so the flicker can use the real clock.
export function drawBeam(ctx, a, b, now) {
    const flick = 0.82 + 0.18 * Math.sin(now * 0.05);
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = rgba(BEAM_GLOW, 0.26 * flick);
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = rgba(BEAM_GLOW, 0.85 * flick);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = rgba(BEAM_CORE, 0.95);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(a[0], a[1], 4.5 * flick, 0, Math.PI * 2);
    ctx.fillStyle = rgba(BEAM_GLOW, 0.5);
    ctx.fill();
    ctx.restore();
}

// A C-RAM tracer: moving dashes along the path, so it looks like a stream of bullets. Null marks a gap.
export function drawTracer(ctx, pts, now) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.setLineDash([3.5, 5]);
    ctx.lineDashOffset = -(now * 0.35) % 12;
    let run = [];
    const flush = () => {
        if (run.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(run[0][0], run[0][1]);
            for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
            ctx.strokeStyle = rgba(INT_TRAIL, 0.32);
            ctx.lineWidth = 3.4;
            ctx.stroke();
            ctx.strokeStyle = rgba("#ffffff", 0.95);
            ctx.lineWidth = 1.3;
            ctx.stroke();
        }
        run = [];
    };
    for (const p of pts) {
        if (!p) flush();
        else run.push(p);
    }
    flush();
    ctx.restore();
}
