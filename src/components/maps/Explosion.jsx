// A burst on the map: light on the ground, a flash, fire, a shock ring, then smoke. Every layer is a painted
// sprite moved with transform and opacity only, so dozens can play at once. Styles are inline because the
// website draws this too, with its own style sheet.
import {useLayoutEffect, useRef} from "react";
import {
    fireSprite,
    glowSprite,
    lightSprite,
    ringSprite,
    smokeSprite,
    sparkSprite,
    spriteURL,
} from "../../services/maps/EffectSpriteService.js";
import {prefersReducedMotion} from "../../services/animation/AnimationFrameService.js";

const WARM = "#ffd9b8";
const RED = "#e0574f";
const CYAN = "#9ecbff";
const WHITE = "#ffffff";

// Across, in pixels, at the zoom a nation fills the screen. --db-fx-scale on the map grows and shrinks them.
const SIZE = {hit: 92, destroy: 138, intercept: 74, mirv: 54, miss: 40};

// How long the light and fire last. The smoke runs on to the end of `life`.
const BURST_MS = 820;

const frames = (...list) => list.map(([offset, opacity, transform]) => ({offset, opacity, transform}));

function layersFor(kind, turn) {
    if (kind === "intercept" || kind === "mirv") {
        const tone = kind === "mirv" ? WHITE : CYAN;
        return [
            {
                src: lightSprite(tone),
                size: 2.6,
                to: frames([0, 0, "scale(.5)"], [0.08, 1, "scale(1)"], [1, 0, "scale(1.05)"]),
            },
            {
                src: ringSprite(CYAN),
                size: 1.5,
                to: frames([0, 1, "scale(.1)"], [0.6, 0.5, "scale(.85)"], [1, 0, "scale(1)"]),
            },
            {
                src: fireSprite(3 + (turn % 2), true),
                size: 0.9,
                to: frames(
                    [0, 1, `rotate(${turn}deg) scale(.15)`],
                    [0.18, 1, `rotate(${turn + 8}deg) scale(.8)`],
                    [1, 0, `rotate(${turn + 22}deg) scale(1.1)`],
                ),
            },
            {
                src: sparkSprite(CYAN),
                size: 1.7,
                to: frames([0, 1, `rotate(${turn}deg) scale(.15)`], [1, 0, `rotate(${turn}deg) scale(1)`]),
            },
            {
                src: glowSprite(tone),
                size: 1.5,
                to: frames([0, 1, "scale(.4)"], [0.12, 1, "scale(1)"], [0.5, 0, "scale(.5)"], [1, 0, "scale(.5)"]),
            },
        ];
    }
    if (kind === "miss")
        return [
            {src: smokeSprite(5), size: 1, to: frames([0, 0.7, "scale(.3)"], [1, 0, "scale(1.1)"])},
            {
                src: glowSprite(WHITE),
                size: 0.8,
                to: frames([0, 1, "scale(.6)"], [0.4, 0, "scale(.4)"], [1, 0, "scale(.4)"]),
            },
        ];
    return [
        {
            src: smokeSprite(1 + (turn % 3)),
            size: 1.05,
            smoke: true,
            to: frames(
                [0, 0, `rotate(${turn}deg) scale(.3)`],
                [0.16, 0.95, `translateY(-2%) rotate(${turn + 4}deg) scale(.72)`],
                [0.55, 0.6, `translateY(-9%) rotate(${turn + 12}deg) scale(1.02)`],
                [1, 0, `translateY(-18%) rotate(${turn + 22}deg) scale(1.28)`],
            ),
        },
        {
            src: lightSprite(WARM),
            size: 3.4,
            to: frames([0, 0, "scale(.4)"], [0.07, 1, "scale(1)"], [0.4, 0.55, "scale(.95)"], [1, 0, "scale(.8)"]),
        },
        {
            src: ringSprite(WARM),
            size: 2.1,
            to: frames([0, 0.95, "scale(.08)"], [0.55, 0.4, "scale(.86)"], [1, 0, "scale(1)"]),
        },
        {
            src: fireSprite(1 + (turn % 3)),
            size: 1,
            to: frames(
                [0, 1, `rotate(${turn}deg) scale(.18)`],
                [0.16, 1, `rotate(${turn + 6}deg) scale(.82)`],
                [0.5, 0.92, `translateY(-4%) rotate(${turn + 16}deg) scale(1)`],
                [1, 0, `translateY(-10%) rotate(${turn + 26}deg) scale(1.08)`],
            ),
        },
        {
            src: sparkSprite(RED),
            size: 2,
            to: frames(
                [0, 1, `rotate(${turn}deg) scale(.12)`],
                [0.7, 0.6, `rotate(${turn}deg) scale(.9)`],
                [1, 0, `rotate(${turn}deg) scale(1)`],
            ),
        },
        {
            src: glowSprite(WARM),
            size: 1.9,
            to: frames([0, 1, "scale(.3)"], [0.08, 1, "scale(1)"], [0.36, 0, "scale(.55)"], [1, 0, "scale(.5)"]),
        },
    ];
}

let count = 0;

export default function Explosion({kind = "hit", life = 850}) {
    const ref = useRef(null);
    const turnRef = useRef(null);
    // Steps through the circle instead of random angles, so bursts side by side never look alike.
    if (turnRef.current == null) turnRef.current = (count++ * 137) % 360;
    const layers = layersFor(kind, turnRef.current);
    const px = SIZE[kind] || SIZE.hit;

    // Before paint, or the first frame shows every layer at full size.
    useLayoutEffect(() => {
        const still = prefersReducedMotion() || !!document.querySelector('[data-reduce-motion="true"]');
        const burst = Math.min(BURST_MS, life - 20);
        const running = [...(ref.current?.children || [])].map((el, i) => {
            const {to, smoke} = layers[i];
            const keys = still ? to.map((k) => ({offset: k.offset, opacity: k.opacity * 0.7})) : to;
            return el.animate?.(keys, {duration: smoke ? life - 20 : burst, easing: "ease-out", fill: "both"});
        });
        return () => running.forEach((a) => a?.cancel());
        // eslint-disable-next-line react-hooks/exhaustive-deps -- one burst per mount
    }, []);

    return (
        <div
            ref={ref}
            aria-hidden="true"
            style={{position: "relative", width: 0, height: 0, pointerEvents: "none", scale: "var(--db-fx-scale, 1)"}}
        >
            {layers.map(({src, size}, i) => {
                const d = Math.round(px * size);
                return (
                    <span
                        key={i}
                        style={{
                            position: "absolute",
                            left: -d / 2,
                            top: -d / 2,
                            width: d,
                            height: d,
                            opacity: 0,
                            background: `url(${spriteURL(src)}) center / 100% 100% no-repeat`,
                        }}
                    />
                );
            })}
        </div>
    );
}
