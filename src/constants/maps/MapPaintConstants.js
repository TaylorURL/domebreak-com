// The flat land fill by zoom: faint far out, where the planet's own picture does the work, and stronger close
// in, where it keeps coasts sharp. Used by WorldMap and useMapVisualEffects.
export const COUNTRY_FILL_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.08, 4, 0.12, 6, 0.3];

// How strongly the whose-land-is-it colors show by zoom. They never fade out, so a close view still says it.
export const COUNTRY_TINT_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 1, 4, 0.9, 6, 0.6];
