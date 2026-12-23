// Colors and zoom curves of the base map, shared by WorldMap, MapLayers and useMapVisualEffects.

// Land stays solid at every zoom, so whose it is never fades; close in it thins just enough for the
// relief to show through.
export const COUNTRY_FILL_OPACITY = ["interpolate", ["linear"], ["zoom"], 3.6, 1, 5.5, 0.8];
export const COUNTRY_TINT_OPACITY = ["interpolate", ["linear"], ["zoom"], 3.6, 1, 5.5, 0.86];

// The land tones a country can take, dark to light.
export const LAND_TONES = ["#222b38", "#293343", "#313c4e", "#3a475b"];
export const BARE_LAND = "#1a222d";

// Sea by depth band, from the shelf (0) to the deepest water (6).
export const SEA_DEPTHS = ["#0e1826", "#0b1420", "#09101a", "#070d15", "#060b11", "#05090e", "#04070b"];
export const SEA = "#05090e";
export const SHELF_LINE = "#1c2b41";
export const GRATICULE_LINE = "#141f2e";

export const BORDER_INK = "#04070c";
export const EDGE_WIDTH = ["interpolate", ["linear"], ["zoom"], 1.5, 1.1, 3, 1.9, 6, 3.4];
// Half the width, so the edge sits just inside the border it follows.
export const EDGE_OFFSET = ["interpolate", ["linear"], ["zoom"], 1.5, 0.55, 3, 0.95, 6, 1.7];
