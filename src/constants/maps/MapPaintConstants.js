// Country fill opacity by zoom: solid far out, fading as the map zooms in so the terrain shows.
// Used by WorldMap and useMapVisualEffects.
export const COUNTRY_FILL_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.96, 3, 0.9, 4, 0.62, 5.5, 0.24];
