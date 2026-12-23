// How a burst on the map looks from its first flash to its last smoke. The game paints it on the sky canvas and
// the website plays the same steps as elements, so both read them from here.
import {
    fireSprite,
    glowSprite,
    lanceSprite,
    lightSprite,
    ringSprite,
    smokeSprite,
    sparkSprite,
} from "./EffectSpriteService.js";
import {prefersReducedMotion} from "../animation/AnimationFrameService.js";

const WARM = "#ffd9b8";
const CYAN = "#9ecbff";
const WHITE = "#ffffff";

// Across, in pixels, at the zoom a nation fills the screen. --db-fx-scale on the map grows and shrinks them.
export const BURST_SIZE = {
    hit: 92,
    destroy: 138,
    cluster: 112,
    hyper: 104,
    thermo: 168,
    intercept: 74,
    mirv: 54,
    miss: 40,
};

// How long the light and fire last. The smoke runs on to the end of `life`.
const FLASH_MS = 820;

// Each step: how far through, how solid, how big, how far turned, and how far risen as a share of its own size.
const frames = (...list) =>
    list.map(([offset, opacity, scale, turn = 0, rise = 0]) => ({offset, opacity, scale, turn, rise}));

// Eight small charges going off one after another across an area, with no fireball of their own.
function clusterLayers(turn) {
    const pops = Array.from({length: 8}, (_, i) => {
        const angle = ((turn + i * 137.5) * Math.PI) / 180;
        const reach = 0.12 + 0.44 * Math.sqrt(i / 7);
        return {
            x: Math.cos(angle) * reach,
            y: Math.sin(angle) * reach * 0.62,
            delay: i * 85,
            spin: turn + i * 60,
            seed: 1 + (i % 3),
        };
    }).sort((a, b) => a.y - b.y);
    return [
        ...pops.map(({x, y, delay, spin, seed}) => ({
            src: smokeSprite(seed),
            size: 0.36,
            x,
            y,
            delay,
            ms: 1700,
            to: frames([0, 0, 0.3, spin], [0.12, 0.85, 0.8, spin], [1, 0, 1.35, spin + 20, 0.3]),
        })),
        ...pops.map(({x, y, delay, spin, seed}) => ({
            src: fireSprite(seed),
            size: 0.32,
            x,
            y,
            delay,
            ms: 620,
            to: frames([0, 1, 0.3, spin], [0.3, 1, 1, spin], [1, 0, 1.15, spin + 14, 0.1]),
        })),
        ...pops.map(({x, y, delay}) => ({
            src: glowSprite(WHITE),
            size: 0.62,
            x,
            y,
            delay,
            ms: 380,
            to: frames([0, 1, 0.4], [0.2, 1, 1], [1, 0, 0.5]),
        })),
    ];
}

// A glide body striking at full speed: a streak straight down, a hard white point, and rings along the ground.
function hyperLayers(turn) {
    return [
        {
            src: smokeSprite(2),
            size: 1.3,
            flat: 0.42,
            smoke: true,
            to: frames([0, 0, 0.2, turn], [0.14, 0.6, 0.85, turn], [1, 0, 1.25, turn + 10]),
        },
        ...[
            [3, 0],
            [1.8, 90],
        ].map(([size, delay]) => ({
            src: ringSprite(WHITE),
            size,
            flat: 0.38,
            delay,
            ms: 640,
            to: frames([0, 1, 0.08], [0.6, 0.55, 0.86], [1, 0, 1]),
        })),
        {
            src: fireSprite(1 + (turn % 3)),
            size: 0.62,
            ms: 760,
            to: frames([0, 1, 0.3, turn], [0.2, 1, 1, turn], [1, 0, 0.9, turn + 10, 0.12]),
        },
        {
            src: sparkSprite(WHITE),
            size: 1.5,
            flat: 0.7,
            ms: 420,
            to: frames([0, 1, 0.2, turn], [1, 0, 1, turn]),
        },
        {
            src: lanceSprite(),
            size: 2.8,
            y: -1.4,
            ms: 560,
            to: frames([0, 1, 1], [0.35, 0.95, 1], [1, 0, 1]),
        },
        {
            src: glowSprite(WHITE),
            size: 1.5,
            ms: 520,
            to: frames([0, 1, 0.6], [0.1, 1, 1], [1, 0, 0.35]),
        },
    ];
}

// A thermonuclear strike: a white-out, a wave along the ground, then a lit cloud climbing on its stem.
function thermoLayers(turn) {
    const stem = [0.08, -0.1, -0.28, -0.46].map((y, i) => ({
        src: smokeSprite(1 + (i % 3)),
        size: 0.5 - i * 0.04,
        y,
        delay: 120 + i * 130,
        ms: 2200 - i * 130,
        to: frames(
            [0, 0, 0.5, turn + i * 70],
            [0.18, 0.95, 0.85, turn + i * 70],
            [0.6, 0.85, 1, turn + i * 70 + 8],
            [1, 0, 1.1, turn + i * 70 + 14],
        ),
    }));
    return [
        {
            src: lightSprite(WARM),
            size: 4.6,
            ms: 1900,
            to: frames([0, 0, 0.5], [0.05, 1, 1], [0.4, 0.6, 0.95], [1, 0, 0.8]),
        },
        {
            src: smokeSprite(5),
            size: 1.7,
            y: 0.14,
            flat: 0.36,
            smoke: true,
            to: frames([0, 0, 0.2, turn], [0.2, 0.9, 0.7, turn], [0.6, 0.7, 1, turn + 6], [1, 0, 1.15, turn + 10]),
        },
        ...[
            [3.5, 0],
            [2.3, 220],
        ].map(([size, delay]) => ({
            src: ringSprite(WARM),
            size,
            y: 0.1,
            flat: 0.4,
            delay,
            ms: 1500,
            to: frames([0, 1, 0.06], [0.6, 0.5, 0.86], [1, 0, 1]),
        })),
        ...stem,
        {
            src: smokeSprite(3),
            size: 1.12,
            flat: 0.74,
            smoke: true,
            to: frames(
                [0, 0, 0.25, turn],
                [0.12, 0.9, 0.6, turn, 0.12],
                [0.55, 0.95, 0.96, turn + 10, 0.56],
                [0.8, 0.6, 1.08, turn + 14, 0.64],
                [1, 0, 1.16, turn + 18, 0.68],
            ),
        },
        {
            src: fireSprite(1 + (turn % 3)),
            size: 0.98,
            flat: 0.72,
            ms: 1900,
            to: frames(
                [0, 1, 0.2, turn],
                [0.16, 1, 0.85, turn + 4, 0.14],
                [0.55, 0.85, 0.95, turn + 14, 0.54],
                [1, 0, 1, turn + 22, 0.72],
            ),
        },
        {
            src: glowSprite(WHITE),
            size: 3.2,
            ms: 620,
            to: frames([0, 1, 0.5], [0.14, 1, 1], [0.5, 0.45, 0.8], [1, 0, 0.6]),
        },
    ];
}

function layersFor(kind, turn) {
    if (kind === "cluster") return clusterLayers(turn);
    if (kind === "hyper") return hyperLayers(turn);
    if (kind === "thermo") return thermoLayers(turn);
    if (kind === "intercept" || kind === "mirv") {
        const tone = kind === "mirv" ? WHITE : CYAN;
        return [
            {
                src: lightSprite(tone),
                size: 2.6,
                to: frames([0, 0, 0.5], [0.08, 1, 1], [1, 0, 1.05]),
            },
            {
                src: ringSprite(CYAN),
                size: 1.5,
                to: frames([0, 1, 0.1], [0.6, 0.5, 0.85], [1, 0, 1]),
            },
            {
                src: fireSprite(3 + (turn % 2), true),
                size: 0.9,
                to: frames([0, 1, 0.15, turn], [0.18, 1, 0.8, turn + 8], [1, 0, 1.1, turn + 22]),
            },
            {
                src: sparkSprite(CYAN),
                size: 1.7,
                to: frames([0, 1, 0.15, turn], [1, 0, 1, turn]),
            },
            {
                src: glowSprite(tone),
                size: 1.5,
                to: frames([0, 1, 0.4], [0.12, 1, 1], [0.5, 0, 0.5], [1, 0, 0.5]),
            },
        ];
    }
    if (kind === "miss")
        return [
            {src: smokeSprite(5), size: 1, to: frames([0, 0.7, 0.3], [1, 0, 1.1])},
            {
                src: glowSprite(WHITE),
                size: 0.8,
                to: frames([0, 1, 0.6], [0.4, 0, 0.4], [1, 0, 0.4]),
            },
        ];
    return [
        {
            src: smokeSprite(1 + (turn % 3)),
            size: 1.05,
            smoke: true,
            to: frames(
                [0, 0, 0.3, turn],
                [0.16, 0.95, 0.72, turn + 4, 0.02],
                [0.55, 0.6, 1.02, turn + 12, 0.09],
                [1, 0, 1.28, turn + 22, 0.18],
            ),
        },
        {
            src: lightSprite(WARM),
            size: 3.4,
            to: frames([0, 0, 0.4], [0.07, 1, 1], [0.4, 0.55, 0.95], [1, 0, 0.8]),
        },
        {
            src: ringSprite(WARM),
            size: 2.1,
            to: frames([0, 0.95, 0.08], [0.55, 0.4, 0.86], [1, 0, 1]),
        },
        {
            src: fireSprite(1 + (turn % 3)),
            size: 1,
            to: frames(
                [0, 1, 0.18, turn],
                [0.16, 1, 0.82, turn + 6],
                [0.5, 0.92, 1, turn + 16, 0.04],
                [1, 0, 1.08, turn + 26, 0.1],
            ),
        },
        {
            src: sparkSprite(WARM),
            size: 2,
            to: frames([0, 1, 0.12, turn], [0.7, 0.6, 0.9, turn], [1, 0, 1, turn]),
        },
        {
            src: glowSprite(WARM),
            size: 1.9,
            to: frames([0, 1, 0.3], [0.08, 1, 1], [0.36, 0, 0.55], [1, 0, 0.5]),
        },
    ];
}

// The layers of one burst, back to front. Each ends at the step it goes dark, so a faded one costs nothing.
// `x` and `y` place a layer off the center, `flat` lays it down on the ground, `delay` starts it late.
export function burstLayers(kind, turn, life) {
    const base = BURST_SIZE[kind] || BURST_SIZE.hit;
    return layersFor(kind, turn).map(({src, size, smoke, ms = FLASH_MS, x = 0, y = 0, flat = 1, delay = 0, to}) => {
        const end = to[to.findLastIndex((k) => k.opacity > 0) + 1]?.offset ?? 1;
        const room = life - 20 - delay;
        return {
            src,
            px: Math.round(base * size),
            x: x * base,
            y: y * base,
            flat,
            delay,
            ms: (smoke ? room : Math.min(ms, room)) * end,
            to: to.filter((k) => k.offset <= end).map((k) => ({...k, offset: k.offset / end})),
        };
    });
}

// Paints one burst `age` ms after it began. `still` holds it in place for players who asked for less motion.
export function drawBurst(ctx, x, y, layers, age, zoom, still) {
    for (const {src, px, x: dx, y: dy, flat, delay, ms, to} of layers) {
        const own = age - delay;
        if (own < 0 || own >= ms) continue;
        const t = 1 - Math.pow(1 - own / ms, 1.7);
        let i = 1;
        while (i < to.length - 1 && t > to[i].offset) i++;
        const a = to[i - 1],
            b = to[i];
        const f = (t - a.offset) / (b.offset - a.offset);
        const mix = (k) => a[k] + (b[k] - a[k]) * f;
        const size = px * zoom * (still ? 1 : mix("scale"));
        ctx.save();
        ctx.globalAlpha = mix("opacity") * (still ? 0.7 : 1);
        ctx.translate(x + dx * zoom, y + dy * zoom - (still ? 0 : mix("rise") * px * zoom));
        if (flat !== 1) ctx.scale(1, flat);
        if (!still) ctx.rotate((mix("turn") * Math.PI) / 180);
        ctx.drawImage(src, -size / 2, -size / 2, size, size);
        ctx.restore();
    }
}

// Whether the player asked for less motion, on the computer or in the game's own settings.
export const calmMotion = () => prefersReducedMotion() || !!document.querySelector('[data-reduce-motion="true"]');
