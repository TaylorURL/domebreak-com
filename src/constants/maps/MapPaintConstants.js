// Shared map paint. Country fill opacity by zoom: solid far out, thinning as the map zooms in so the
// terrain shows. Used by WorldMap and useMapVisualEffects.
export const COUNTRY_FILL_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.96, 3.4, 0.82, 4.5, 0.62, 6, 0.48];

// The standing colors have their own alpha, so this curve only thins them as the terrain comes up.
export const COUNTRY_TINT_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 1, 4, 0.92, 5.5, 0.68, 7, 0.5];

// The map's place names. MapLibre draws them on this machine, from the font the page already loaded.
export const MAP_FONT = ["IBM Plex Sans Condensed"];
