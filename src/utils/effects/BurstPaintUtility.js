// Paints one frame of an explosion on a 2D canvas, centered on 0,0. Flat color and hard edges, no blur, so a
// frame is a few dozen small fills. `t` runs 0 to 1 over the burst's life.
import {clamp01} from "../math/MathUtility.js";

const WHITE = "#ffffff";
const STRIKE = {pale: "#ffd9d5", main: "#e0574f", deep: "#8f2e29"};
const SHIELD = {pale: "#d8eaff", main: "#9ecbff", deep: "#3d76ff"};
const DUST = {pale: "#dfe6f0", main: "#8f9bb0", deep: "#4c5a70"};

// `r` is the reach of the shockwave in px. `points` is how many spikes the fireball has.
export const BURSTS = {
    hit: {r: 58, points: 11, sparks: 14, ink: STRIKE, scorch: 0.42, rings: 2},
    destroy: {r: 86, points: 14, sparks: 22, ink: STRIKE, scorch: 0.46, rings: 3},
    intercept: {r: 50, points: 8, sparks: 16, ink: SHIELD, scorch: 0, rings: 2},
    mirv: {r: 34, points: 6, sparks: 8, ink: SHIELD, scorch: 0, rings: 1},
    miss: {r: 20, points: 5, sparks: 5, ink: DUST, scorch: 0, rings: 1},
    kill: {r: 40, ink: STRIKE},
};

// Room for the sparks, which fly a little past the shockwave.
export const BURST_REACH = 1.3;

const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const span = (t, from, to) => clamp01((t - from) / (to - from));

// A repeatable 0..1 for spike or spark `i`, so a burst keeps its shape from frame to frame.
const scatter = (seed, i) => {
    const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    return x - Math.floor(x);
};

function star(ctx, radius, points, seed, turn) {
    ctx.beginPath();
    const n = points * 2;
    for (let i = 0; i < n; i++) {
        const r = i % 2 ? radius * (0.42 + 0.16 * scatter(seed, i)) : radius * (0.72 + 0.28 * scatter(seed, i));
        const a = turn + (i / n) * Math.PI * 2 + (scatter(seed + 3, i) - 0.5) * 0.16;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
}

function ring(ctx, radius, width, color, alpha) {
    if (width < 0.4 || alpha <= 0 || radius <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.min(width, radius);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
}

function sparks(ctx, t, spec, seed) {
    const {r, ink} = spec;
    for (let i = 0; i < spec.sparks; i++) {
        const k = span(t, 0.04 + 0.08 * scatter(seed + 7, i), 0.72 + 0.28 * scatter(seed + 9, i));
        if (k <= 0 || k >= 1) continue;
        const a = ((i + scatter(seed + 5, i) * 0.8) / spec.sparks) * Math.PI * 2;
        const far = r * (0.75 + 0.5 * scatter(seed + 1, i));
        const nose = far * easeOut(k);
        const tail = nose - r * 0.34 * (1 - k);
        const w = r * 0.045 * (1 - k * 0.6);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        ctx.globalAlpha = 1;
        ctx.fillStyle = k < 0.35 ? WHITE : i % 2 ? ink.main : ink.pale;
        ctx.beginPath();
        ctx.moveTo(cos * tail, sin * tail);
        ctx.lineTo(cos * nose - sin * w, sin * nose + cos * w);
        ctx.lineTo(cos * (nose + w * 2), sin * (nose + w * 2));
        ctx.lineTo(cos * nose + sin * w, sin * nose - cos * w);
        ctx.fill();
    }
}

// The mark over a destroyed unit: four heavy corners slam in and a cross is struck through.
function kill(ctx, t, spec) {
    const {r, ink} = spec;
    const gone = 1 - span(t, 0.78, 1);
    const d = r * (1.3 - 0.62 * easeOut(t / 0.28));
    const arm = r * 0.34;
    ctx.globalAlpha = gone;
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
    ctx.strokeStyle = ink.main;
    ctx.lineWidth = r * 0.12;
    for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ]) {
        ctx.beginPath();
        ctx.moveTo(x * (d - arm), y * d);
        ctx.lineTo(x * d, y * d);
        ctx.lineTo(x * d, y * (d - arm));
        ctx.stroke();
    }
    const c = r * 0.36;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = r * 0.15;
    for (const [k, dir] of [
        [easeOut(span(t, 0.2, 0.38)), 1],
        [easeOut(span(t, 0.3, 0.48)), -1],
    ]) {
        if (!k) continue;
        ctx.beginPath();
        ctx.moveTo(-c * dir, -c);
        ctx.lineTo((-c + 2 * c * k) * dir, -c + 2 * c * k);
        ctx.stroke();
    }
}

export function paintBurst(ctx, kind, t, seed) {
    const spec = BURSTS[kind] || BURSTS.hit;
    if (kind === "kill") return kill(ctx, t, spec);
    const {r, ink, points} = spec;

    if (spec.scorch) {
        ctx.globalAlpha = 0.72 * (1 - span(t, 0.55, 1));
        ctx.fillStyle = "#05070b";
        star(ctx, r * spec.scorch * easeOut(t / 0.3) * 1.3, points, seed + 2, 0.3);
        ctx.fill();
    }

    for (let i = spec.rings - 1; i >= 0; i--) {
        const k = span(t, 0.03 + i * 0.13, 0.7 + i * 0.15);
        if (k <= 0 || k >= 1) continue;
        const reach = r * (1 - i * 0.2);
        ring(
            ctx,
            reach * easeOut(k),
            r * (0.24 - i * 0.05) * Math.pow(1 - k, 1.25),
            i === 0 ? (k < 0.3 ? WHITE : ink.pale) : ink.main,
            k > 0.8 ? (1 - k) / 0.2 : 1,
        );
    }

    // Three stacked stars burn out from the inside: white first, then the pale one, then the main color.
    const grow = easeOut(t / 0.2);
    const turn = scatter(seed, 0) * Math.PI;
    ctx.globalAlpha = 1;
    for (const [size, until, color, spin] of [
        [0.66, 0.84, ink.deep, 0],
        [0.58, 0.72, ink.main, 0.1],
        [0.42, 0.56, ink.pale, -0.12],
        [0.32, 0.42, WHITE, 0.2],
    ]) {
        const left = 1 - span(t, until * 0.4, until);
        if (left <= 0) continue;
        ctx.fillStyle = color;
        star(ctx, r * size * grow * Math.pow(left, 0.7), points, seed, turn + spin);
        ctx.fill();
    }

    sparks(ctx, t, spec, seed);
}
