// Animates the ocean-depth layers, which already cover only water, so no custom shader
// is needed. Stops for reduced motion and while the tab is hidden.
import {prefersReducedMotion, startPausableRaf} from "../animation/AnimationFrameService.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

const FPS = 28;
const MIN_DT = 1000 / FPS;

export function startWater(map) {
    if (!map || prefersReducedMotion()) return () => {};
    const set = (layer, prop, value) =>
        safeMap(map, (m) => {
            if (m.getLayer(layer)) m.setPaintProperty(layer, prop, value);
        });
    return startPausableRaf(
        (t) => {
            const s = t / 1000;
            set("ocean-glow", "fill-opacity", 0.06 + 0.05 * Math.sin(s * 0.9));
            set("ocean-contour", "line-translate", [Math.cos(s * 0.5) * 1.6, Math.sin(s * 0.7) * 1.2]);
            set("ocean-contour", "line-opacity", 0.1 + 0.05 * Math.sin(s * 0.6 + 1.5));
        },
        {minDtMs: MIN_DT, pauseWhenHidden: true},
    );
}
