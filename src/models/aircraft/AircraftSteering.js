// How any aircraft turns, moves, climbs and leaves a trail, shared by every kind of flight.
import {HANGAR_SPEC, TRAIL_DT, TRAIL_LEN} from "../../constants/games/GameConstants.js";
import {offsetKmPolar, unwrapLng, wrapAnglePi} from "../../utils/geo/GeoUtility.js";
import {clampSym} from "../../utils/math/MathUtility.js";

// The point radiusKm from o at angle ang (east = 0, counterclockwise), the same angles bearingTo() uses.
export const polarFrom = offsetKmPolar;

// The heading from `from` to `to` along the shortest path on the globe, in polarFrom's angles. A flat
// bearing would send far-north flights the long way around instead of over the pole.
export function bearingTo(from, to) {
    const rad = Math.PI / 180;
    const la1 = from.lat * rad,
        la2 = to.lat * rad,
        dLng = (to.lng - from.lng) * rad;
    const y = Math.sin(dLng) * Math.cos(la2);
    const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLng);
    return Math.PI / 2 - Math.atan2(y, x); // compass (0 = N, clockwise) -> math angle (0 = E, ccw)
}

// Rotate `cur` toward `target` by at most `maxDelta`, shortest way around.
function turnToward(cur, target, maxDelta) {
    const d = wrapAnglePi(target - cur);
    return Math.abs(d) <= maxDelta ? target : cur + Math.sign(d) * maxDelta;
}

// Turns toward `desired` no faster than turnRate, then moves one step the way the plane is pointing.
export function advance(u, desired, speedKm, turnRate, dt) {
    u.hdg = turnToward(u.hdg == null ? desired : u.hdg, desired, turnRate * dt);
    const p = polarFrom(u, speedKm * dt, u.hdg);
    let lat = p.lat,
        lng = p.lng;
    // Flying over a pole pushes latitude past 90, so fold it back across the pole and flip the
    // heading; a bad latitude also crashes map.project().
    if (lat > 90) {
        lat = 180 - lat;
        lng += 180;
        u.hdg = -u.hdg;
    } else if (lat < -90) {
        lat = -180 - lat;
        lng += 180;
        u.hdg = -u.hdg;
    }
    u.lng = unwrapLng(lng, 0); // keep coordinates sane across the antimeridian
    u.lat = lat;
    u.face = polarFrom(u, Math.max(18, speedKm), u.hdg);
}

export function hangarCapOf(baseType, acType) {
    return HANGAR_SPEC[baseType]?.[acType] || 0;
}

// Rate-limited approach toward a target — kills every altitude pop (go-arounds,
// capture handoffs) by slewing instead of snapping.
export function slew(cur, tgt, maxDelta) {
    const base = cur ?? tgt;
    return base + clampSym(tgt - base, maxDelta);
}

export function recordTrail(u, dt) {
    u._trailT = (u._trailT || 0) + dt;
    if (u._trailT < TRAIL_DT) return;
    u._trailT = 0;
    (u.trail ||= []).push([u.lng, u.lat, u.alt || 0]);
    if (u.trail.length > TRAIL_LEN) u.trail.shift();
}
