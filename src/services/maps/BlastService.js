// Draws every explosion. Each has its own small canvas, but one shared loop steps them all, and the soft
// shapes are painted once and reused, so a full salvo costs a few hundred image copies a frame.
import {BLASTS} from "../../constants/maps/BlastConstants.js";
import {clamp01} from "../../utils/math/MathUtility.js";
import {prefersReducedMotion} from "../animation/AnimationFrameService.js";

const SPRITE = 128;
// Past this many at once, new ones are drawn at one pixel per point with fewer pieces.
const BUSY = 18;
const TAU = Math.PI * 2;

// Fire runs from white through the attacker's color into slate smoke.
const HEAT = {
    own: {hot: "235,243,255", mid: "110,158,255", low: "43,100,240"},
    ally: {hot: "235,243,255", mid: "158,203,255", low: "95,168,255"},
    hostile: {hot: "255,240,236", mid: "255,138,124", low: "224,87,79"},
    shield: {hot: "255,255,255", mid: "190,221,255", low: "110,170,255"},
};
const SMOKE = "120,136,154";

const sprites = new Map();

function soft(rgb, core) {
    const key = `${rgb}|${core}`;
    let sprite = sprites.get(key);
    if (sprite) return sprite;
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = SPRITE;
    const ctx = sprite.getContext("2d");
    const half = SPRITE / 2;
    const fill = ctx.createRadialGradient(half, half, 0, half, half, half);
    fill.addColorStop(0, `rgba(${rgb},1)`);
    fill.addColorStop(core, `rgba(${rgb},0.82)`);
    fill.addColorStop(core + (1 - core) * 0.45, `rgba(${rgb},0.26)`);
    fill.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, SPRITE, SPRITE);
    sprites.set(key, sprite);
    return sprite;
}

// Small repeatable random numbers, so one blast keeps its shape from frame to frame.
function seeded(seed) {
    let s = seed >>> 0 || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

const easeOut = (t) => 1 - (1 - t) ** 3;
const span = (t, from, to) => clamp01((t - from) / (to - from));

function pieces(kind, busy, rand) {
    const large = kind === "hit" || kind === "destroy";
    const fires = large ? (busy ? 6 : 11) : kind === "intercept" ? 6 : 3;
    const sparks = busy ? 6 : kind === "intercept" ? 20 : kind === "destroy" ? 18 : large ? 12 : 6;
    return {
        fires: Array.from({length: fires}, (_, i) => {
            const turn = (i / fires) * TAU + rand() * 0.9;
            const reach = i === 0 ? 0 : 0.05 + rand() * 0.13;
            return {x: Math.cos(turn) * reach, y: Math.sin(turn) * reach, r: 0.13 + rand() * 0.1, wait: rand() * 110};
        }),
        sparks: Array.from({length: sparks}, (_, i) => ({
            turn: (i / sparks) * TAU + rand() * 0.5,
            reach: 0.24 + rand() * 0.24,
            wait: rand() * 50,
            width: 0.8 + rand() * 1,
        })),
    };
}

function stamp(ctx, sprite, x, y, r, alpha) {
    if (alpha <= 0.004 || r <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
}

function ring(ctx, c, r, width, color, alpha) {
    if (alpha <= 0.004 || width <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TAU);
    ctx.stroke();
}

function paint(blast, t) {
    const {ctx, size, scale, kind, heat, parts, life} = blast;
    const c = size / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, blast.canvas.width, blast.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const large = kind === "hit" || kind === "destroy";
    const hot = soft(heat.hot, 0.3);
    const mid = soft(heat.mid, 0.22);
    const low = soft(heat.low, 0.16);

    if (blast.still) {
        const fade = 1 - span(t, life * 0.4, life);
        stamp(ctx, low, c, c, size * 0.3, 0.7 * fade);
        stamp(ctx, hot, c, c, size * 0.13, fade);
        ring(ctx, c, size * 0.36, 1.5, `rgb(${heat.mid})`, 0.9 * fade);
        ctx.globalAlpha = 1;
        return;
    }

    // Smoke goes down first so the fire burns through it.
    if (large) {
        const smoke = soft(SMOKE, 0.12);
        for (const f of parts.fires) {
            const age = span(t, 260 + f.wait * 2, life);
            if (age <= 0) continue;
            const drift = easeOut(age);
            stamp(
                ctx,
                smoke,
                c + f.x * size * (1.5 + drift * 0.6),
                c + f.y * size * (1.5 + drift * 0.6) - drift * size * 0.07,
                size * f.r * (1.05 + drift * 0.75),
                0.34 * Math.sin(Math.min(1, age * 5) * (Math.PI / 2)) * (1 - age) ** 1.3,
            );
        }
    }

    ctx.globalCompositeOperation = "lighter";
    const burn = large ? 1 : 0.55;
    for (const f of parts.fires) {
        const age = span(t, 20 + f.wait, (large ? 1050 : 620) + f.wait * 2);
        if (age <= 0 || age >= 1) continue;
        const grow = easeOut(Math.min(1, age * 2.4));
        const x = c + f.x * size * (0.4 + grow);
        const y = c + f.y * size * (0.4 + grow);
        const r = size * f.r * (0.35 + grow * 0.85);
        stamp(ctx, low, x, y, r * 1.35, 0.75 * burn * (1 - age) ** 0.8);
        stamp(ctx, mid, x, y, r, 0.8 * burn * Math.max(0, 1 - age * 1.35));
        stamp(ctx, hot, x, y, r * 0.62, Math.max(0, 1 - age * 2.1));
    }

    // The flash: a wide bloom and a hard white core.
    const flash = 1 - span(t, 40, large ? 300 : 200);
    if (flash > 0) {
        stamp(ctx, mid, c, c, size * (0.3 + 0.2 * span(t, 0, 90)), 0.85 * flash);
        stamp(ctx, hot, c, c, size * 0.2, flash);
    }
    ctx.globalCompositeOperation = "source-over";

    // Shock front: a crisp ring that races out and thins, with a second behind a large blast.
    const wave = span(t, 30, large ? 900 : 620);
    if (wave > 0 && wave < 1) {
        const reach = easeOut(wave);
        ring(ctx, c, size * (0.05 + 0.43 * reach), 0.6 + 3 * (1 - wave), `rgb(${heat.hot})`, 0.95 * (1 - wave) ** 1.1);
        if (large) {
            const back = span(t, 170, 1200);
            ring(
                ctx,
                c,
                size * (0.04 + 0.32 * easeOut(back)),
                1.4,
                `rgb(${heat.mid})`,
                back > 0 ? 0.75 * (1 - back) : 0,
            );
        }
    }

    ctx.lineCap = "round";
    ctx.strokeStyle = `rgb(${heat.hot})`;
    for (const s of parts.sparks) {
        const age = span(t, 30 + s.wait, (large ? 640 : 520) + s.wait);
        if (age <= 0 || age >= 1) continue;
        const tip = size * s.reach * easeOut(age);
        const tail = size * s.reach * easeOut(Math.max(0, age - 0.16));
        ctx.globalAlpha = (1 - age) ** 1.2;
        ctx.lineWidth = s.width * (1 - age * 0.5);
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(s.turn) * tail, c + Math.sin(s.turn) * tail);
        ctx.lineTo(c + Math.cos(s.turn) * tip, c + Math.sin(s.turn) * tip);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

const live = new Set();
let frame = 0;

// Timed by the page's own clock, the same one that decides when a finished explosion is taken away.
function step() {
    frame = 0;
    const now = performance.now();
    for (const blast of live) {
        blast.start ??= now;
        const t = now - blast.start;
        if (t >= blast.life) {
            blast.ctx.setTransform(1, 0, 0, 1, 0, 0);
            blast.ctx.clearRect(0, 0, blast.canvas.width, blast.canvas.height);
            live.delete(blast);
        } else paint(blast, t);
    }
    if (live.size) frame = requestAnimationFrame(step);
}

// Starts an explosion on a canvas and returns the function that stops it.
export function playBlast(canvas, kind, side) {
    const spec = BLASTS[kind] || BLASTS.hit;
    const busy = live.size >= BUSY;
    const scale = busy ? 1 : Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(spec.size * scale);
    const rand = seeded(Math.floor(Math.random() * 4294967296));
    const airburst = kind === "intercept" || kind === "miss" || kind === "mirv";
    const blast = {
        canvas,
        ctx: canvas.getContext("2d"),
        kind,
        scale,
        size: spec.size,
        life: spec.life,
        heat: airburst ? HEAT.shield : HEAT[side] || HEAT.hostile,
        parts: pieces(kind, busy, rand),
        still: prefersReducedMotion() || !!document.querySelector('[data-reduce-motion="true"]'),
        start: null,
    };
    live.add(blast);
    if (!frame) frame = requestAnimationFrame(step);
    return () => live.delete(blast);
}
