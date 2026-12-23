import {interpGC} from "@game/utils/geo/GeodesicUtility.js";

// Seconds a burst keeps lighting the ground under it.
export const BURST_SEC = 3.2;

const TILE = 512;
const FIELD_OF_VIEW = (36.87 * Math.PI) / 180;

/**
 * The map zoom that draws the globe with a given radius on screen.
 *
 * @param {number} radius Wanted radius in px.
 * @param {number} height Map height in px, which sets the camera's distance.
 * @param {number} lat Camera latitude: the map scales the globe up toward the poles.
 * @returns {number}
 */
export function zoomForRadius(radius, height, lat) {
    // The visible edge is where the view line touches the sphere, a little outside its true radius.
    const focal = (0.5 * height) / Math.tan(FIELD_OF_VIEW / 2);
    const edge = (r) => (focal * r) / Math.sqrt((focal + r) ** 2 - r ** 2);
    let low = 1;
    let high = radius * 8;
    for (let i = 0; i < 40; i++) {
        const mid = (low + high) / 2;
        if (edge(mid) < radius) low = mid;
        else high = mid;
    }
    return Math.log2((low * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / TILE);
}

const along = (m, f) => interpGC(m.from[0], m.from[1], m.to[0], m.to[1], f);
const easeOut = (t) => 1 - (1 - t) * (1 - t);

// Seconds since `time` on a clock that starts over every `loop` seconds.
export const sinceOn = (loop, t, time) => (((t - time) % loop) + loop) % loop;

// Everything in the air at scene second `t`, in the shape the game's SkyLayer draws.
export function skyAt(missiles, t, loop) {
    const projectiles = [];
    const interceptors = [];
    for (const m of missiles) {
        const age = sinceOn(loop, t, m.t0);
        const end = m.kill ? m.kill.at : 1;
        if (age === 0 || age > m.dur * end) continue;
        projectiles.push({
            id: m.id,
            slot: m.slot,
            type: "silo",
            warhead: m.warhead,
            progress: Math.min(end, age / m.dur),
            fromLng: m.from[0],
            fromLat: m.from[1],
            toLng: m.to[0],
            toLat: m.to[1],
        });
        if (!m.kill) continue;
        const climbed = (age - (m.dur * end - m.kill.climb)) / m.kill.climb;
        if (climbed <= 0) continue;
        const [lng, lat] = m.kill.battery;
        const hit = along(m, end);
        const at = (f) => interpGC(lng, lat, hit[0], hit[1], f);
        const now = at(climbed);
        const before = at(Math.max(0, climbed - 0.05));
        interceptors.push({
            id: m.id,
            srcType: m.kill.unit === "thaad" ? "thaad" : "",
            fromLng: lng,
            fromLat: lat,
            toLng: hit[0],
            toLat: hit[1],
            lng: now[0],
            lat: now[1],
            pLng: before[0],
            pLat: before[1],
            altNorm: easeOut(climbed) * 0.82,
        });
    }
    return {projectiles, interceptors};
}

// Every burst the script holds, with the second it goes off.
export function burstsOf(missiles) {
    return missiles.map((m) => {
        const end = m.kill ? m.kill.at : 1;
        const [lng, lat] = along(m, end);
        return {id: m.id, kind: m.kill ? "intercept" : "hit", time: m.t0 + m.dur * end, lng, lat};
    });
}

// The ground light under each burst at second `t`: `glow` jumps to 1 and dies away.
export function burstLight(bursts, t, loop) {
    const features = [];
    for (const b of bursts) {
        const age = sinceOn(loop, t, b.time);
        if (age > BURST_SEC) continue;
        features.push({
            type: "Feature",
            properties: {hit: b.kind === "hit" ? 1 : 0, glow: (1 - age / BURST_SEC) ** 2},
            geometry: {type: "Point", coordinates: [b.lng, b.lat]},
        });
    }
    return {type: "FeatureCollection", features};
}

// How many faint lights a full-size city spreads around itself, and how far in degrees.
const SUBURBS = 60;
const SUBURB_DEG = 1.7;

// City lights as map points. `power` runs 0 to 1 by population, on a log scale, and bigger cities
// spread a cluster of fainter lights. Placed by index, so the pattern never changes.
export function cityLights(cities) {
    const features = [];
    const add = (lng, lat, power, suburb) =>
        features.push({
            type: "Feature",
            properties: {power, suburb},
            geometry: {type: "Point", coordinates: [lng, lat]},
        });
    for (const list of Object.values(cities || {})) {
        for (const c of list) {
            const power = Math.min(1, Math.max(0, (Math.log10(Math.max(1, c.p || 0)) - 4.6) / 2.6));
            add(c.lng, c.lat, power, 0);
            const count = Math.round(SUBURBS * power * power);
            for (let i = 1; i <= count; i++) {
                const turn = i * 2.4 + c.lng;
                // A sine as cheap noise: rings of equal reach would read as a flower.
                const noise = Math.abs(Math.sin(i * 12.9898 + c.lat * 78.233));
                const reach = SUBURB_DEG * power * (0.18 + 0.82 * noise ** 3);
                add(
                    c.lng + (reach * Math.cos(turn)) / Math.cos((c.lat * Math.PI) / 180),
                    c.lat + reach * Math.sin(turn),
                    Math.min(1, power * (1.25 - noise)),
                    1,
                );
            }
        }
    }
    return {type: "FeatureCollection", features};
}
