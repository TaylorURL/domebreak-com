// One color scale for the HUD and the map, so they always match. Green is healthy, red is
// danger, and the middle has no color, so color only shows when it means something.

export const VIT_GREEN = "#5fe39a",
    VIT_WHITE = "#ffffff",
    VIT_RED = "#e0574f";

// MapLibre paint expression mapping a 0..1 `vit` feature property to the same
// red → white → green band, so map circles match the HUD colours exactly.
export function vitPaint(prop = "vit") {
    return ["interpolate", ["linear"], ["get", prop], 0, VIT_RED, 0.5, VIT_WHITE, 1, VIT_GREEN];
}
