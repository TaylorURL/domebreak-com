// Shared map paint, used by WorldMap and useMapVisualEffects. Country fill opacity by zoom: solid far out, thinning
// as the map zooms in so the terrain shows, then solid again as the terrain, too coarse that close, fades away.
export const COUNTRY_FILL_OPACITY = [
    "interpolate",
    ["linear"],
    ["zoom"],
    2,
    0.94,
    3.4,
    0.7,
    4.5,
    0.56,
    5.4,
    0.45,
    6.2,
    1,
];

// The standing colors have their own alpha, so this curve only thins them as the terrain comes up.
export const COUNTRY_TINT_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 1, 4, 0.92, 5.5, 0.8, 7, 0.7];

// The shore line. A fjord coast seen from far out packs dozens of lines into a few pixels, so the line stays thin
// and faint until the camera is close enough to tell one inlet from the next. The tint already shows the edge.
export const COUNTRY_LINE_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 0.4, 4, 0.55, 5.2, 0.9, 6.5, 1.4];
export const COUNTRY_LINE_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.5, 4, 0.5, 5.2, 0.75, 6.5, 1];

// The map's place names. MapLibre draws them on this machine, from the font the page already loaded.
export const MAP_FONT = ["IBM Plex Sans Condensed"];
