// How a burst on the map looks from its first flash to its last smoke. The game paints it on the sky canvas and
// the website plays the same steps as elements, so both read them from here.
import {fireSprite, glowSprite, lightSprite, ringSprite, smokeSprite, sparkSprite} from "./EffectSpriteService.js";
import {prefersReducedMotion} from "../animation/AnimationFrameService.js";

const WARM = "#ffd9b8";
const CYAN = "#9ecbff";
const WHITE = "#ffffff";

// Across, in pixels, at the zoom a nation fills the screen. --db-fx-scale on the map grows and shrinks them.
export const BURST_SIZE = {hit: 92, destroy: 138, intercept: 74, mirv: 54, miss: 40};

// How long the light and fire last. The smoke runs on to the end of `life`.
const FLASH_MS = 820;

// Each step: how far through, how solid, how big, how far turned, and how far risen as a share of its own size.
const frames = (...list) =>
    list.map(([offset, opacity, scale, turn = 0, rise = 0]) => ({offset, opacity, scale, turn, rise}));

function layersFor(kind, turn) {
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
export function burstLayers(kind, turn, life) {
    return layersFor(kind, turn).map(({src, size, smoke, to}) => {
        const end = to[to.findLastIndex((k) => k.opacity > 0) + 1]?.offset ?? 1;
        return {
            src,
            px: Math.round((BURST_SIZE[kind] || BURST_SIZE.hit) * size),
            ms: (smoke ? life - 20 : Math.min(FLASH_MS, life - 20)) * end,
            to: to.filter((k) => k.offset <= end).map((k) => ({...k, offset: k.offset / end})),
        };
    });
}

// Paints one burst `age` ms after it began. `still` holds it in place for players who asked for less motion.
export function drawBurst(ctx, x, y, layers, age, zoom, still) {
    for (const {src, px, ms, to} of layers) {
        if (age < 0 || age >= ms) continue;
        const t = 1 - Math.pow(1 - age / ms, 1.7);
        let i = 1;
        while (i < to.length - 1 && t > to[i].offset) i++;
        const a = to[i - 1],
            b = to[i];
        const f = (t - a.offset) / (b.offset - a.offset);
        const mix = (k) => a[k] + (b[k] - a[k]) * f;
        const size = px * zoom * (still ? 1 : mix("scale"));
        ctx.save();
        ctx.globalAlpha = mix("opacity") * (still ? 0.7 : 1);
        ctx.translate(x, y - (still ? 0 : mix("rise") * px * zoom));
        if (!still) ctx.rotate((mix("turn") * Math.PI) / 180);
        ctx.drawImage(src, -size / 2, -size / 2, size, size);
        ctx.restore();
    }
}

// Whether the player asked for less motion, on the computer or in the game's own settings.
export const calmMotion = () => prefersReducedMotion() || !!document.querySelector('[data-reduce-motion="true"]');
