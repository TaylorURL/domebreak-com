// Paints a small globe from the country grid, one pixel at a time, with no map behind it. A frame at SIZE is
// about 22,000 lookups.
import {countryIndexAt, gidOfIndex} from "../geo/CountryOwnerUtility.js";
import {LAND_TONES} from "../../constants/maps/MapPaintConstants.js";
import {SOLID} from "./PoliticalTintUtility.js";

const SIZE = 168;
const R = SIZE / 2;
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const SEA = [9, 17, 30];
const COUNTRY_COUNT = 256; // the grid stores a country in one byte

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

// Where each pixel sits on the sphere and how brightly it is lit, worked out once.
const disc = (() => {
    const at = [];
    for (let j = 0; j < SIZE; j++)
        for (let i = 0; i < SIZE; i++) {
            const x = (i + 0.5 - R) / R;
            const y = (R - j - 0.5) / R;
            const d = x * x + y * y;
            if (d >= 1) continue;
            const z = Math.sqrt(1 - d);
            at.push(x, y, z, 0.62 + 0.5 * Math.max(0, z * 0.7 - x * 0.35 + y * 0.5), j * SIZE + i);
        }
    return new Float32Array(at);
})();

// The color of every country in the grid, from GID_0 -> standing key. Anyone missing is neutral land.
export function minimapColors(standingByGid) {
    const out = new Uint8Array(COUNTRY_COUNT * 3);
    for (let i = 1; i < COUNTRY_COUNT; i++) {
        const key = standingByGid.get(gidOfIndex(i));
        out.set(rgb(key && key !== "neutral" ? SOLID[key] : LAND_TONES[2]), i * 3);
    }
    out.set(SEA, 0);
    return out;
}

export function createMinimapSurface() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(SIZE, SIZE);
    const country = new Uint8Array(SIZE * SIZE);
    return {
        canvas,
        paint(lng0, lat0, colors) {
            const s0 = Math.sin(lat0 * RAD);
            const c0 = Math.cos(lat0 * RAD);
            const px = image.data;
            for (let k = 0; k < disc.length; k += 5) {
                const x = disc[k];
                const y = disc[k + 1];
                const z = disc[k + 2];
                const n = disc[k + 4];
                const lat = Math.asin(Math.max(-1, Math.min(1, z * s0 + y * c0))) * DEG;
                const lng = lng0 + Math.atan2(x, z * c0 - y * s0) * DEG;
                const id = countryIndexAt(((((lng + 180) % 360) + 360) % 360) - 180, lat);
                country[n] = id;
                const edge = id !== country[n - 1] || id !== country[n - SIZE];
                const lit = disc[k + 3] * (edge ? 1.75 : 1);
                const o = n * 4;
                px[o] = colors[id * 3] * lit;
                px[o + 1] = colors[id * 3 + 1] * lit;
                px[o + 2] = colors[id * 3 + 2] * lit;
                px[o + 3] = 255;
            }
            ctx.putImageData(image, 0, 0);
        },
    };
}

// A place on the small globe as x and y from -1 to 1, or null when it is round the back.
export function toMinimap(lng, lat, lng0, lat0) {
    const dl = (lng - lng0) * RAD;
    const s = Math.sin(lat * RAD);
    const c = Math.cos(lat * RAD);
    const s0 = Math.sin(lat0 * RAD);
    const c0 = Math.cos(lat0 * RAD);
    if (s0 * s + c0 * c * Math.cos(dl) < 0.05) return null;
    return [c * Math.sin(dl), -(c0 * s - s0 * c * Math.cos(dl))];
}

// The place under a point on the small globe, the other way round. Null off the disc.
export function fromMinimap(x, y, lng0, lat0) {
    const d = x * x + y * y;
    if (d >= 1) return null;
    const z = Math.sqrt(1 - d);
    const s0 = Math.sin(lat0 * RAD);
    const c0 = Math.cos(lat0 * RAD);
    const lng = lng0 + Math.atan2(x, z * c0 + y * s0) * DEG;
    return [((((lng + 180) % 360) + 360) % 360) - 180, Math.asin(z * s0 - y * c0) * DEG];
}
