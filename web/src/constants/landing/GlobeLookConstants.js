// How the landing page's globe is painted: Earth at dusk. Literal colors, because MapLibre cannot read
// CSS variables; the ones that have a token carry its name.
export const GLOBE_LOOK = {
    // Sea floor by depth band, shelf (0) to trench (6).
    ocean: ["#16355c", "#112a4a", "#0d213c", "#0a1a30", "#081426", "#060f1d", "#040a15"],
    shelfGlow: "#2a5a94",
    land: "#0c1626",
    landOpacity: 0.78,
    border: "#5a7499",
    home: "#2b64f0", // --accent-fill
    homeLine: "#a9c6ff",
    hostile: "#e0574f", // --red
    ally: "#5fa8ff", // --ally
    sensor: "#9ecbff", // --cyan
    cityGlow: "#ffe2b8",
    cityCore: "#fff3de",
    burst: "#fff1dc",
};

const byDepth = (colors) => ["match", ["get", "depth"], ...colors.flatMap((c, i) => [i, c]), colors[3]];

// One value per nation standing, keyed on the country code the map tiles carry.
const byStanding = ({home, hostile, ally}, values, rest) => {
    const pairs = [];
    if (home.length) pairs.push(home, values.home);
    if (hostile.length) pairs.push(hostile, values.hostile);
    if (ally.length) pairs.push(ally, values.ally);
    return pairs.length ? ["match", ["get", "GID_0"], ...pairs, rest] : rest;
};

/**
 * The paint changes that turn the game's map into the dusk globe.
 *
 * @param {{home: string[], hostile: string[], ally: string[]}} standing Country codes by standing.
 * @returns {Array<[string, string, *]>} Layer id, paint property and value.
 */
export function globePaint(standing) {
    const L = GLOBE_LOOK;
    return [
        ["bg", "background-color", L.ocean[6]],
        ["ocean-depth", "fill-color", byDepth(L.ocean)],
        ["ocean-glow", "fill-color", L.shelfGlow],
        // The depth file is cut into tiles, and from orbit its outlines show the cuts.
        ["ocean-contour", "line-width", 0],
        ["relief", "raster-opacity", 1],
        ["relief", "raster-contrast", 0.6],
        ["relief", "raster-brightness-max", 0.6],
        ["regions-fill", "fill-opacity", 0],
        ["country-fill", "fill-color", L.land],
        ["country-fill", "fill-opacity", L.landOpacity],
        ["country-tint", "fill-color", byStanding(standing, L, "#000000")],
        ["country-tint", "fill-opacity", byStanding(standing, {home: 0.26, hostile: 0.22, ally: 0.1}, 0)],
        ["country-line", "line-color", byStanding(standing, {...L, home: L.homeLine}, L.border)],
        ["country-line", "line-width", byStanding(standing, {home: 1.2, hostile: 1.1, ally: 0.8}, 0.5)],
        ["country-line", "line-opacity", byStanding(standing, {home: 0.95, hostile: 0.8, ally: 0.5}, 0.35)],
    ];
}
