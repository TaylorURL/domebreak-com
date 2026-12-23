// How cities are drawn, shared by the match and the menu's war. Features carry `cap`, `dead`, `vit` (0..1) and
// `color`, the holder's.
import {vitPaint} from "../../utils/vitality/VitalityUtility.js";

const INK = "#04070c";
const size = (capital, city) => ["case", ["==", ["get", "cap"], 1], capital, city];
const byZoom = (far, near) => ["interpolate", ["linear"], ["zoom"], 1.6, far, 4, near];

export const CITY_DOT = {
    "circle-radius": byZoom(size(3, 1.6), size(6, 3.6)),
    "circle-color": ["case", ["==", ["get", "dead"], 1], INK, "#ffffff"],
    "circle-stroke-color": ["get", "color"],
    "circle-stroke-width": byZoom(size(1.6, 1), size(3, 2)),
};

// A damaged city gets a ring that grows thicker and redder as its health falls.
export const CITY_HEALTH = {
    "circle-radius": byZoom(size(6, 4), size(12, 8.5)),
    "circle-color": "rgba(0,0,0,0)",
    "circle-stroke-width": ["interpolate", ["linear"], ["get", "vit"], 0, 4, 1, 1.4],
    "circle-stroke-color": vitPaint(),
    "circle-stroke-opacity": ["interpolate", ["linear"], ["get", "vit"], 0.9, 1, 1, 0],
};

export const CITY_RUIN = {
    "circle-radius": byZoom(size(6, 4.5), size(12, 9)),
    "circle-color": INK,
    "circle-stroke-color": "#e0574f",
    "circle-stroke-width": 3,
};
