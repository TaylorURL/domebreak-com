// A burst played as elements: light on the ground, a flash, fire, a shock ring, then smoke. Styles are inline
// because the website draws this too, with its own style sheet. In the game, SkyLayer paints bursts instead.
import {useLayoutEffect, useRef} from "react";
import {burstLayers, calmMotion} from "../../services/maps/BurstService.js";
import {spriteURL} from "../../services/maps/EffectSpriteService.js";

let count = 0;

export default function Explosion({kind = "hit", life = 850}) {
    const ref = useRef(null);
    const turnRef = useRef(null);
    // Steps through the circle instead of random angles, so bursts side by side never look alike.
    if (turnRef.current == null) turnRef.current = (count++ * 137) % 360;
    const layers = burstLayers(kind, turnRef.current, life);

    // Before paint, or the first frame shows every layer at full size.
    useLayoutEffect(() => {
        const still = calmMotion();
        const running = [...(ref.current?.children || [])].map((el, i) => {
            const {to, ms, x, y, flat, delay} = layers[i];
            const place = `translate(${x}px, ${y}px)`;
            const keys = to.map((k) => ({
                offset: k.offset,
                opacity: still ? k.opacity * 0.7 : k.opacity,
                transform: still
                    ? `${place} scaleY(${flat})`
                    : `${place} translateY(${-k.rise * 100}%) scaleY(${flat}) rotate(${k.turn}deg) scale(${k.scale})`,
            }));
            const run = el.animate?.(keys, {duration: ms, delay, easing: "ease-out", fill: "both"});
            if (run) run.onfinish = () => (el.style.display = "none");
            return run;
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
            {layers.map(({src, px: d}, i) => {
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
