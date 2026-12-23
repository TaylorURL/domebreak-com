// How large tokens and blasts are drawn at a zoom. They shrink to pips over the whole earth instead of
// vanishing, so who stands where still reads there.
import {norm01} from "../math/MathUtility.js";

const FAR = 1.7;
const NEAR = 4.2;
const TOKEN_MIN = 0.4;
const FX_MIN = 0.55;

export const unitScaleAt = (zoom) => TOKEN_MIN + (1 - TOKEN_MIN) * norm01(zoom, FAR, NEAR);

export function applyMapScale(container, zoom) {
    const k = norm01(zoom, FAR, NEAR);
    container.style.setProperty("--db-unit-scale", unitScaleAt(zoom).toFixed(3));
    container.style.setProperty("--db-fx-scale", (FX_MIN + (1 - FX_MIN) * k).toFixed(3));
}

export function clearMapScale(container) {
    container.style.removeProperty("--db-unit-scale");
    container.style.removeProperty("--db-fx-scale");
}
