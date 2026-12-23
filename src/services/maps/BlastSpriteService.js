// The painted pieces every explosion is built from: billows of fire that cool into smoke, a broken shock
// front, and a soft glow. Each is worked out once from noise and reused.
import {clamp01} from "../../utils/math/MathUtility.js";

export const SPRITE = 128;
export const VARIANTS = 4;

// How much heat is left in a billow at each step, from just lit to cold smoke.
const COOLING = [-0.5, -0.16, 0.16, 0.46, 0.76, 1.4];
export const STAGES = COOLING.length;

// Fire falls from white through the attacker's color to an ember and then to smoke.
const FIRE = {
    own: {hot: [226, 238, 255], mid: [122, 168, 255], low: [43, 100, 240], ember: [22, 44, 104]},
    ally: {hot: [234, 246, 255], mid: [158, 203, 255], low: [88, 156, 240], ember: [28, 62, 100]},
    hostile: {hot: [255, 232, 218], mid: [255, 158, 128], low: [224, 87, 79], ember: [100, 32, 32]},
    shield: {hot: [246, 251, 255], mid: [186, 219, 255], low: [104, 156, 226], ember: [44, 72, 108]},
};
const SMOKE_LIT = [142, 152, 166];
const SMOKE_DARK = [26, 32, 41];

const smooth = (t) => t * t * (3 - 2 * t);
const step01 = (from, to, v) => smooth(clamp01((v - from) / (to - from)));

function hash(x, y, seed) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(x - xi);
    const v = smooth(y - yi);
    const top = hash(xi, yi, seed) * (1 - u) + hash(xi + 1, yi, seed) * u;
    const low = hash(xi, yi + 1, seed) * (1 - u) + hash(xi + 1, yi + 1, seed) * u;
    return top * (1 - v) + low * v;
}

function fractal(x, y, seed, folded) {
    let sum = 0;
    let gain = 0.5;
    let scale = 1;
    for (let i = 0; i < 4; i++) {
        const n = noise(x * scale, y * scale, seed + i * 17);
        sum += gain * (folded ? 1 - Math.abs(n * 2 - 1) : n);
        gain *= 0.5;
        scale *= 2.03;
    }
    return sum / 0.9375;
}

// The costly pieces are built by generators that pause every few rows, so they can be spread over idle moments.
const ROWS_PER_STEP = 8;
function finish(steps) {
    let at = steps.next();
    while (!at.done) at = steps.next();
}

// One billow's shape: how solid it is, how hot, and which way each bump faces.
const fields = new Map();
function fieldOf(variant) {
    if (!fields.has(variant)) finish(buildField(variant));
    return fields.get(variant);
}

function* buildField(variant) {
    if (fields.has(variant)) return;
    const n = SPRITE * SPRITE;
    const body = new Float32Array(n);
    const heat = new Float32Array(n);
    const height = new Float32Array(n);
    const wisp = new Float32Array(n);
    const seed = 101 + variant * 211;
    for (let y = 0; y < SPRITE; y++) {
        if (y % ROWS_PER_STEP === 0) yield;
        for (let x = 0; x < SPRITE; x++) {
            const i = y * SPRITE + x;
            const nx = (x + 0.5) / SPRITE - 0.5;
            const ny = (y + 0.5) / SPRITE - 0.5;
            const edge = 1 - (Math.hypot(nx, ny) * 2) / (0.5 + 0.48 * fractal(nx * 4 + 9, ny * 4 + 9, seed, false));
            const bump = fractal(nx * 3.4 + 31, ny * 3.4 + 31, seed + 7, true);
            body[i] = step01(0, 0.62, edge);
            wisp[i] = step01(0.3, 0.62, fractal(nx * 5 + 70, ny * 5 + 70, seed + 13, false));
            const vein = fractal(nx * 6.5 + 13, ny * 6.5 + 13, seed + 29, true);
            heat[i] = step01(-0.05, 0.75, edge) * (0.12 + 0.55 * bump + 0.85 * vein * vein);
            height[i] = Math.sqrt(clamp01(edge)) * 0.95 + bump * 0.34;
        }
    }
    const light = new Float32Array(n);
    // Measured a few pixels apart, so the light rolls over the bumps instead of catching every grain.
    const s = 4;
    for (let y = s; y < SPRITE - s; y++) {
        for (let x = s; x < SPRITE - s; x++) {
            const i = y * SPRITE + x;
            const dx = height[i + s] - height[i - s];
            const dy = height[i + SPRITE * s] - height[i - SPRITE * s];
            light[i] = clamp01(0.42 + (dx * 0.5 + dy * 0.85) * 1.25);
        }
    }
    fields.set(variant, {body, heat, light, wisp});
}

const lerp = (a, b, t) => a + (b - a) * t;

function canvasOf(size) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    return canvas;
}

const billows = new Map();

// A billow of fire `stage` steps into cooling. Its thick parts stay lit after its edges have gone to smoke.
export function billow(side, variant, stage) {
    const key = `${side}|${variant}|${stage}`;
    let sprite = billows.get(key);
    if (sprite) return sprite;
    const {body, heat, light, wisp} = fieldOf(variant);
    const {hot, mid, low, ember} = FIRE[side];
    sprite = canvasOf(SPRITE);
    const ctx = sprite.getContext("2d");
    const img = ctx.createImageData(SPRITE, SPRITE);
    const px = img.data;
    const cold = COOLING[stage];
    for (let i = 0; i < body.length; i++) {
        if (body[i] <= 0) continue;
        const t = heat[i] - cold;
        const toEmber = step01(0, 0.22, t);
        const toLow = step01(0.1, 0.42, t);
        const toMid = step01(0.34, 0.78, t);
        const toHot = step01(0.66, 1.15, t);
        for (let c = 0; c < 3; c++) {
            let v = lerp(SMOKE_DARK[c], SMOKE_LIT[c], light[i]);
            v = lerp(v, ember[c], toEmber);
            v = lerp(v, low[c], toLow);
            v = lerp(v, mid[c], toMid);
            v = lerp(v, hot[c], toHot);
            // The bumps keep their shade while they burn, so the fire has a surface.
            px[i * 4 + c] = v * lerp(1, 0.72 + light[i] * 0.42, 1 - toHot * 0.7);
        }
        // Fire is solid to its edge; smoke is thin and full of holes.
        px[i * 4 + 3] = 255 * lerp(body[i] ** 1.5 * (0.32 + 0.4 * wisp[i]), Math.min(1, body[i] * 1.5), toLow);
    }
    ctx.putImageData(img, 0, 0);
    billows.set(key, sprite);
    return sprite;
}

const glows = new Map();

// A soft pool of light with no edge.
export function glow(side, tone) {
    const key = `${side}|${tone}`;
    let sprite = glows.get(key);
    if (sprite) return sprite;
    const rgb = FIRE[side][tone].join(",");
    sprite = canvasOf(SPRITE);
    const ctx = sprite.getContext("2d");
    const half = SPRITE / 2;
    const fill = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (let i = 0; i <= 10; i++) fill.addColorStop(i / 10, `rgba(${rgb},${((1 - i / 10) ** 2.4).toFixed(3)})`);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, SPRITE, SPRITE);
    glows.set(key, sprite);
    return sprite;
}

const FRONT = SPRITE * 2;
const fronts = new Map();
// The front's shape, the same for every side: how solid each pixel is and how brightly lit.
let frontShape = null;

function* buildFrontShape() {
    if (frontShape) return;
    const solid = new Float32Array(FRONT * FRONT);
    const lit = new Float32Array(FRONT * FRONT);
    for (let y = 0; y < FRONT; y++) {
        if (y % ROWS_PER_STEP === 0) yield;
        for (let x = 0; x < FRONT; x++) {
            const nx = ((x + 0.5) / FRONT - 0.5) * 2;
            const ny = ((y + 0.5) / FRONT - 0.5) * 2;
            const r = Math.hypot(nx, ny);
            const wobble = fractal(nx * 1.7 + 20, ny * 1.7 + 20, 877, false);
            const rim = 0.7 + wobble * 0.3;
            const behind = r / rim;
            if (behind > 1.03 || behind < 0.45) continue;
            const thick = step01(0.36, 0.72, fractal(nx * 2.6 + 50, ny * 2.6 + 50, 991, false));
            const trail = ((behind - 0.45) / 0.55) ** 1.5;
            const i = y * FRONT + x;
            solid[i] = clamp01(trail) * (1 - step01(0.8, 1.03, behind)) * thick;
            lit[i] = 0.4 * step01(0.6, 0.95, behind);
        }
    }
    frontShape = {solid, lit};
}

// The shock front: a ragged band of lit dust, thick in some places and gone in others.
export function shockFront(side) {
    let sprite = fronts.get(side);
    if (sprite) return sprite;
    if (!frontShape) finish(buildFrontShape());
    const {solid, lit} = frontShape;
    const {hot, mid} = FIRE[side];
    sprite = canvasOf(FRONT);
    const ctx = sprite.getContext("2d");
    const img = ctx.createImageData(FRONT, FRONT);
    for (let i = 0; i < solid.length; i++) {
        if (solid[i] <= 0) continue;
        for (let c = 0; c < 3; c++) img.data[i * 4 + c] = lerp(mid[c], hot[c], lit[i]);
        img.data[i * 4 + 3] = 255 * solid[i];
    }
    ctx.putImageData(img, 0, 0);
    fronts.set(side, sprite);
    return sprite;
}

function* warmSteps() {
    for (let v = 0; v < VARIANTS; v++) yield* buildField(v);
    yield* buildFrontShape();
    for (const side of ["hostile", "own", "shield", "ally"]) {
        shockFront(side);
        yield;
        for (const tone of ["hot", "mid", "low"]) glow(side, tone);
        yield;
        for (let v = 0; v < VARIANTS; v++) {
            for (let s = 0; s < STAGES; s++) {
                billow(side, v, s);
                yield;
            }
        }
    }
}

// Milliseconds of work one idle moment is given, and how much of it must be left when a step starts, so none runs
// into the next frame.
const IDLE_WORK_MS = 4;
const IDLE_SPARE_MS = 2;

// Paints what a first explosion needs ahead of time, a little in each idle moment. Returns the function that stops it.
export function warmBlastSprites() {
    if (!window.requestIdleCallback) return () => {};
    const steps = warmSteps();
    let idle = 0;
    const work = (deadline) => {
        const until = performance.now() + IDLE_WORK_MS;
        do {
            if (steps.next().done) return;
        } while (performance.now() < until && deadline.timeRemaining() > IDLE_SPARE_MS);
        idle = window.requestIdleCallback(work);
    };
    idle = window.requestIdleCallback(work);
    return () => window.cancelIdleCallback(idle);
}
