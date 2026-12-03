// Which country owns a point, from a 0.25-degree grid. The game's real borders, used so
// the AI is held to the same border as the player.
import {COUNTRY_H, COUNTRY_RLE_B64, COUNTRY_W, GIDS} from "../../constants/geo/CountryGridConstants.js";
import {clamp} from "../math/MathUtility.js";

const STEP = 360 / COUNTRY_W;

// Unpacks the compressed grid once at load. Each run is 3 bytes: value, count low, count high.
const owner = (() => {
    const bin = atob(COUNTRY_RLE_B64);
    const cells = new Uint8Array(COUNTRY_W * COUNTRY_H);
    let p = 0;
    for (let i = 0; i + 2 < bin.length; i += 3) {
        const v = bin.charCodeAt(i);
        const n = bin.charCodeAt(i + 1) | (bin.charCodeAt(i + 2) << 8);
        if (v) cells.fill(v, p, p + n);
        p += n;
    }
    return cells;
})();

const colOf = (lng) => ((Math.floor((lng + 180) / STEP) % COUNTRY_W) + COUNTRY_W) % COUNTRY_W;
const rowOf = (lat) => clamp(Math.floor((lat + 90) / STEP), 0, COUNTRY_H - 1);

// GID_0 (ISO3) of the country under a point, or null if none (ocean / unclaimed).
export function countryGidAt(lng, lat) {
    const idx = owner[rowOf(lat) * COUNTRY_W + colOf(lng)];
    return idx ? GIDS[idx] : null;
}

// Keyed by GID_0. The scan below walks all 1,036,800 cells, so the result is
// held for the life of the process.
const landCellCache = new Map();

// Cells shrink toward the poles, so each is weighted by cos(lat) and `area` is the
// true relative land area.
export function countryLandCells(gid) {
    if (!gid) return {cells: [], area: 0};
    const cached = landCellCache.get(gid);
    if (cached) return cached;
    const idx = GIDS.indexOf(gid);
    const cells = [];
    let area = 0;
    if (idx > 0) {
        for (let r = 0; r < COUNTRY_H; r++) {
            const lat = -90 + (r + 0.5) * STEP;
            const wgt = Math.cos((lat * Math.PI) / 180);
            const rowBase = r * COUNTRY_W;
            for (let c = 0; c < COUNTRY_W; c++) {
                if (owner[rowBase + c] === idx) {
                    cells.push({lng: -180 + (c + 0.5) * STEP, lat, w: wgt});
                    area += wgt;
                }
            }
        }
    }
    const out = {cells, area};
    landCellCache.set(gid, out);
    return out;
}
