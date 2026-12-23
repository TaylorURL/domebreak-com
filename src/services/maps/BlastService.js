// Draws every explosion. Each has its own small canvas, but one shared loop steps them all, and every piece
// is a reused sprite, so a full salvo costs a few hundred image copies a frame.
import {blastSpec} from "../../constants/maps/BlastConstants.js";
import {clamp01} from "../../utils/math/MathUtility.js";
import {prefersReducedMotion} from "../animation/AnimationFrameService.js";
import {billow, glow, shockFront, STAGES, VARIANTS} from "./BlastSpriteService.js";

// Past this many at once, new ones are drawn at one pixel per point with fewer pieces.
const BUSY = 8;
const TAU = Math.PI * 2;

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

// One billow. It starts at x, y and travels dx, dy as it grows from r0 to r1, all as shares of the canvas.
// `cool` is how much of its life it takes to turn to smoke.
function puff(rand, p) {
    return {
        x: 0,
        y: 0,
        dx: 0,
        dy: 0,
        wait: 0,
        cool: 0.55,
        alpha: 1,
        variant: Math.floor(rand() * VARIANTS),
        turn: rand() * TAU,
        spin: (rand() - 0.5) * 0.9,
        ...p,
    };
}

// Burning scraps thrown out of the fire. They slow, fall and go out at different distances.
function scraps(rand, count, reach, turn, spread) {
    return Array.from({length: count}, () => {
        const a = turn + (rand() - 0.5) * spread;
        const far = reach * (0.35 + rand() * 0.65);
        return {
            x: Math.cos(a) * far,
            y: Math.sin(a) * far,
            wait: rand() * 90,
            life: 380 + rand() * 520,
            r: 0.7 + rand(),
        };
    });
}

function fireball(rand, count, reach, r, life) {
    const from = rand() * TAU;
    return Array.from({length: count}, (_, i) => {
        const core = i === count - 1;
        const a = from + (i / (count - 1)) * TAU + (rand() - 0.5) * 0.8;
        const far = core ? 0 : reach * (0.45 + rand() * 0.75);
        const big = r * (core ? 1.05 : 0.6 + rand() * 0.55);
        return puff(rand, {
            x: Math.cos(a) * far * 0.25,
            y: Math.sin(a) * far * 0.25,
            dx: Math.cos(a) * far,
            dy: Math.sin(a) * far * 0.85,
            r0: big * 0.3,
            r1: big,
            wait: core ? 0 : rand() * 90,
            life: life * (0.7 + rand() * 0.3),
            cool: core ? 0.5 : 0.3 + rand() * 0.2,
        });
    });
}

// Each shape gives its billows back to front, its flash, its shock front, its light on the land and its scraps.
const SHAPES = {
    blast: (rand, life) => ({
        puffs: fireball(rand, 13, 0.115, 0.15, life),
        scraps: scraps(rand, 9, 0.36, 0, TAU),
        flash: {r: 0.24, ms: 170},
        heart: {x: 0, y: 0, r: 0.2, ms: 750},
        front: {r: 0.48, ms: 560, alpha: 0.6},
        light: {r: 0.5, ms: 900, alpha: 0.5},
    }),
    shell: (rand, life) => ({
        puffs: fireball(rand, 5, 0.11, 0.17, life),
        scraps: scraps(rand, 4, 0.34, 0, TAU),
        flash: {r: 0.24, ms: 120},
        light: {r: 0.46, ms: 420, alpha: 0.4},
    }),
    // A scatter of small bursts going off one after another.
    cluster: (rand, life) => {
        const from = rand() * TAU;
        const pops = Array.from({length: 5}, (_, i) => {
            const a = from + (i / 5) * TAU + rand() * 0.7;
            const far = i === 0 ? 0.03 : 0.17 + rand() * 0.14;
            return {x: Math.cos(a) * far, y: Math.sin(a) * far * 0.8, wait: i * 85 + rand() * 50};
        });
        return {
            puffs: pops.flatMap(({x, y, wait}) =>
                [0, 1, 2].map((i) =>
                    puff(rand, {
                        x,
                        y,
                        dx: (rand() - 0.5) * 0.09,
                        dy: (rand() - 0.7) * 0.07,
                        r0: 0.03,
                        r1: 0.075 + rand() * 0.045,
                        wait: wait + i * 24,
                        life: life * 0.62,
                        cool: 0.34,
                    }),
                ),
            ),
            pops,
            scraps: scraps(rand, 6, 0.42, 0, TAU),
            light: {r: 0.5, ms: 760, alpha: 0.4},
        };
    },
    // A glider arrives nearly flat, so the fire is thrown forward along its course in a long tongue.
    lance: (rand, life, angle) => {
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const along = Array.from({length: 11}, (_, i) => {
            const k = i / 10;
            const off = (rand() - 0.5) * (0.03 + k * 0.12);
            const far = k * 0.34;
            const big = 0.11 - k * 0.05 + rand() * 0.025;
            return puff(rand, {
                x: ux * far * 0.35 - uy * off * 0.3,
                y: uy * far * 0.35 + ux * off * 0.3,
                dx: ux * far - uy * off,
                dy: uy * far + ux * off,
                r0: big * 0.35,
                r1: big,
                wait: k * 80,
                life: life * (0.6 + rand() * 0.3),
                cool: 0.42 - k * 0.2,
            });
        });
        return {
            puffs: along.reverse(),
            scraps: scraps(rand, 12, 0.46, angle, 0.8),
            flash: {r: 0.15, ms: 130},
            heart: {x: 0, y: 0, r: 0.12, ms: 500},
            streak: {angle, ms: 260},
            front: {r: 0.3, ms: 380, alpha: 0.45},
            light: {r: 0.42, ms: 700, alpha: 0.45, x: ux * 0.1, y: uy * 0.1},
        };
    },
    // A cap of fire that climbs on its stem, with a skirt of dust running out along the ground.
    mushroom: (rand, life) => {
        const skirt = Array.from({length: 13}, (_, i) => {
            const a = (i / 13) * TAU + rand() * 0.4;
            const far = 0.13 + rand() * 0.1;
            return puff(rand, {
                x: Math.cos(a) * 0.04,
                y: 0.03 + Math.sin(a) * 0.015,
                dx: Math.cos(a) * far,
                dy: Math.sin(a) * far * 0.32,
                r0: 0.04,
                r1: 0.085 + rand() * 0.035,
                wait: 120 + rand() * 160,
                life: life * (0.7 + rand() * 0.15),
                cool: 0.12,
                alpha: 0.9,
            });
        });
        const stem = Array.from({length: 7}, (_, i) =>
            puff(rand, {
                x: (rand() - 0.5) * 0.02,
                y: 0.02,
                dx: (rand() - 0.5) * 0.02,
                dy: -0.034 * i,
                r0: 0.04,
                r1: 0.068 - i * 0.003 + rand() * 0.012,
                wait: 160 + i * 70,
                life: life * 0.9,
                cool: 0.44,
            }),
        );
        const cap = Array.from({length: 17}, (_, i) => {
            const a = rand() * TAU;
            const wide = i < 3 ? 0.03 : 0.06 + rand() * 0.095;
            return puff(rand, {
                x: Math.cos(a) * 0.03,
                y: Math.sin(a) * 0.03 - 0.01,
                dx: Math.cos(a) * wide,
                dy: Math.sin(a) * wide * 0.34 - 0.235,
                r0: 0.06,
                r1: 0.078 + rand() * 0.045,
                wait: rand() * 90,
                life: life * (0.86 + rand() * 0.14),
                cool: 0.62 - wide * 1.9 + rand() * 0.1,
                climb: true,
            });
        });
        return {
            puffs: [...skirt, ...stem, ...cap],
            scraps: scraps(rand, 10, 0.3, -Math.PI / 2, 3.4),
            flash: {r: 0.36, ms: 260},
            front: {r: 0.5, ms: 1000, alpha: 0.6, flat: 0.45},
            heart: {x: 0, y: -0.2, r: 0.2, ms: 2000},
            light: {r: 0.5, ms: 2400, alpha: 0.62},
        };
    },
    // A burst in the air: a small bright knot, with the wreck carrying on along its course and falling.
    air: (rand, life, angle) => ({
        puffs: [
            ...Array.from({length: 4}, (_, i) =>
                puff(rand, {
                    dx: Math.cos(angle) * 0.075 * (i + 1),
                    dy: Math.sin(angle) * 0.075 * (i + 1) + 0.016 * i * i,
                    r0: 0.03,
                    r1: 0.085 - i * 0.013,
                    wait: 30 + i * 45,
                    life: life * 0.9,
                    cool: 0.2,
                    alpha: 0.85,
                }),
            ).reverse(),
            ...fireball(rand, 5, 0.06, 0.105, life * 0.7),
        ],
        scraps: scraps(rand, 9, 0.44, angle, 1.5),
        flash: {r: 0.2, ms: 120},
        light: {r: 0.34, ms: 340, alpha: 0.35},
    }),
};

function stamp(ctx, sprite, x, y, r, alpha) {
    if (alpha <= 0.004 || r <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
}

// The wind takes the smoke up and to the right.
const WIND = {x: 0.055, y: -0.045};

function drawPuff(ctx, size, side, p, t) {
    const age = span(t, p.wait, p.wait + p.life);
    if (age <= 0 || age >= 1) return;
    const out = p.climb ? age ** 0.62 * (1.6 - 0.6 * age) : easeOut(Math.min(1, age * 1.9));
    const grow = easeOut(Math.min(1, age * 3.2));
    const heat = Math.min(1, age / p.cool);
    const blown = Math.max(0, age - p.cool * 0.7);
    const x = p.x + p.dx * out + WIND.x * blown;
    const y = p.y + p.dy * out + WIND.y * blown;
    const r = (p.r0 + (p.r1 - p.r0) * grow) * (1 + blown * 0.55) * size;
    const fade = p.alpha * Math.min(1, age * 14) * (1 - span(age, 0.45, 1)) ** 1.25;
    const at = heat * (STAGES - 1);
    const stage = Math.min(STAGES - 1, Math.floor(at));
    const next = at - stage;
    const turn = p.turn + p.spin * age;
    ctx.save();
    ctx.translate((0.5 + x) * size, (0.5 + y) * size);
    ctx.rotate(turn);
    stamp(ctx, billow(side, p.variant, stage), 0, 0, r, fade);
    if (next > 0.02 && stage < STAGES - 1) stamp(ctx, billow(side, p.variant, stage + 1), 0, 0, r, fade * next);
    ctx.restore();
}

function paint(blast, t) {
    const {ctx, size, scale, side, parts, life} = blast;
    const c = size / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, blast.canvas.width, blast.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    if (blast.still) {
        const fade = 1 - span(t, life * 0.4, life);
        stamp(ctx, glow(side, "low"), c, c, size * 0.45, 0.6 * fade);
        stamp(ctx, billow(side, 0, 1), c, c, size * 0.2, fade);
        ctx.globalAlpha = 1;
        return;
    }

    const {light, flash, front, streak, pops, heart} = parts;
    const lit = (1 - span(t, 60, light.ms)) ** 1.6 * (0.88 + 0.12 * Math.sin(t * 0.045));
    stamp(
        ctx,
        glow(side, "low"),
        c + (light.x || 0) * size,
        c + (light.y || 0) * size,
        light.r * size,
        light.alpha * lit,
    );

    if (front) {
        const wave = span(t, 40, front.ms);
        if (wave > 0 && wave < 1) {
            const r = size * (0.05 + (front.r - 0.05) * easeOut(wave));
            ctx.save();
            ctx.translate(c, c);
            ctx.scale(1, front.flat || 0.86);
            stamp(ctx, shockFront(side), 0, 0, r, front.alpha * (1 - wave) ** 1.3);
            ctx.restore();
        }
    }

    for (const p of parts.puffs) drawPuff(ctx, size, side, p, t);

    ctx.globalCompositeOperation = "lighter";
    // The heat inside the fire, which joins the billows into one body.
    if (heart) {
        const k = 1 - span(t, 80, heart.ms);
        const up = easeOut(Math.min(1, t / 900));
        const y = c + heart.y * up * size;
        stamp(ctx, glow(side, "mid"), c + heart.x * size, y, heart.r * size, 0.55 * k);
    }
    if (flash) {
        const k = (1 - span(t, 0, flash.ms)) ** 1.5;
        stamp(ctx, glow(side, "mid"), c, c, flash.r * size * 1.25, 0.7 * k);
        stamp(ctx, glow(side, "hot"), c, c, flash.r * size * 0.7, 0.95 * k);
    }
    if (pops) {
        for (const pop of pops) {
            const k = t < pop.wait ? 0 : 1 - span(t, pop.wait, pop.wait + 130);
            stamp(ctx, glow(side, "hot"), c + pop.x * size, c + pop.y * size, size * 0.1, k);
        }
    }
    if (streak) {
        const k = 1 - span(t, 0, streak.ms);
        if (k > 0) {
            ctx.save();
            ctx.translate(c, c);
            ctx.rotate(streak.angle);
            ctx.scale(1, 0.12);
            stamp(ctx, glow(side, "hot"), size * 0.05, 0, size * 0.42, 0.9 * k);
            ctx.restore();
        }
    }
    for (const s of parts.scraps) {
        const age = span(t, 30 + s.wait, 30 + s.wait + s.life);
        if (age <= 0 || age >= 1) continue;
        const out = easeOut(age);
        const x = c + s.x * out * size;
        const y = c + (s.y * out + 0.07 * age * age) * size;
        stamp(ctx, glow(side, "mid"), x, y, s.r * 3.4 * (1 - age * 0.5), (1 - age) ** 1.3);
        stamp(ctx, glow(side, "hot"), x, y, s.r * 1.6, (1 - age) ** 2);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
}

const live = new Set();
let frame = 0;

// How long a blast can go between drawings. The burst itself moves fast and is drawn for every frame of a 60 Hz
// screen; the smoke after it only drifts, so a large one is drawn half as often.
const BURST_MS = 700;
const LARGE_PX = 300;
const FAST_GAP_MS = 14;
const SLOW_GAP_MS = 30;
const gapOf = (blast, t) => (t > BURST_MS && blast.canvas.width > LARGE_PX ? SLOW_GAP_MS : FAST_GAP_MS);

// The most drawing one frame takes on, in canvas pixels times pieces: about one large mushroom cloud and a half.
// What is left over goes first in the next frame.
const FRAME_WORK = 680 * 680 * 56;
const workOf = (blast) => blast.canvas.width ** 2 * blast.parts.puffs.length;

// Timed by the page's own clock, the same one that decides when a finished explosion is taken away.
function step() {
    frame = 0;
    const now = performance.now();
    const due = [];
    for (const blast of live) {
        blast.start ??= now;
        const t = now - blast.start;
        if (t >= blast.life) {
            blast.ctx.setTransform(1, 0, 0, 1, 0, 0);
            blast.ctx.clearRect(0, 0, blast.canvas.width, blast.canvas.height);
            live.delete(blast);
            continue;
        }
        const late = (now - blast.drawn) / gapOf(blast, t);
        if (late >= 1) due.push({blast, t, late});
    }
    due.sort((a, b) => b.late - a.late);
    let work = 0;
    for (const {blast, t} of due) {
        work += workOf(blast);
        if (work > FRAME_WORK && work > workOf(blast)) break;
        paint(blast, t);
        blast.drawn = now;
    }
    if (live.size) frame = requestAnimationFrame(step);
}

// Starts an explosion on a canvas and returns the function that stops it. `angle` is the way the missile was
// travelling on screen, in radians.
export function playBlast(canvas, {kind, side, warhead, angle}) {
    const spec = blastSpec(kind, warhead);
    const busy = live.size >= BUSY;
    const scale = busy ? 1 : Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(spec.size * scale);
    const rand = seeded(Math.floor(Math.random() * 4294967296));
    const parts = SHAPES[spec.shape](rand, spec.life, angle ?? rand() * TAU);
    if (busy) {
        parts.puffs = parts.puffs.filter((_, i) => i % 3 !== 0);
        parts.scraps = parts.scraps.slice(0, 3);
    }
    const blast = {
        canvas,
        ctx: canvas.getContext("2d"),
        scale,
        size: spec.size,
        life: spec.life,
        side: spec.shape === "air" ? "shield" : side === "own" || side === "ally" ? side : "hostile",
        parts,
        still: prefersReducedMotion() || !!document.querySelector('[data-reduce-motion="true"]'),
        start: null,
        drawn: 0,
    };
    live.add(blast);
    if (!frame) frame = requestAnimationFrame(step);
    return () => live.delete(blast);
}
