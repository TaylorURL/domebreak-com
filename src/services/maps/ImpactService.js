// Works out what made each explosion. World events say where a missile landed but not which missile it was, so
// the missiles in the air are remembered between ticks and matched to the landings that follow.
import {blastSpec} from "../../constants/maps/BlastConstants.js";
import {occludedByGlobe} from "../../utils/geo/GeodesicUtility.js";
import {trackPoint} from "../../models/worlds/World.js";

// How far back along its path a missile's course is measured.
const COURSE_BACK = 0.04;

function courseOnScreen(map, p) {
    try {
        const from = map.project(trackPoint(p, 1 - COURSE_BACK));
        const to = map.project([p.toLng, p.toLat]);
        return Math.hypot(to.x - from.x, to.y - from.y) < 0.5 ? undefined : Math.atan2(to.y - from.y, to.x - from.x);
    } catch {
        return undefined;
    }
}

// Whether any part of an explosion there would show.
export function blastInView(map, {lng, lat, kind, warhead}) {
    if (!map) return true;
    if (occludedByGlobe(map, lng, lat)) return false;
    const pad = blastSpec(kind, warhead).size / 2;
    const box = map.getContainer();
    const {x, y} = map.project([lng, lat]);
    // Bursts in the air are drawn up to 70 px above their spot.
    return x > -pad && x < box.clientWidth + pad && y > -pad && y < box.clientHeight + pad + 70;
}

export function createImpactTracker() {
    let flying = new Map();
    return {
        // Call after a tick's events are handled.
        remember(w) {
            flying = new Map(w.projectiles.map((p) => [p.id, p]));
        },
        // The warhead and course behind a hit, destroy or intercept event.
        cause(w, e, map) {
            const up = new Set(w.projectiles.map((p) => p.id));
            const air = e.type === "intercept";
            for (const p of flying.values()) {
                if (up.has(p.id)) continue;
                if (air ? p.lng !== e.lng || p.lat !== e.lat : p.targetId !== e.cityId) continue;
                flying.delete(p.id);
                return {warhead: air ? undefined : p.warhead, angle: map ? courseOnScreen(map, p) : undefined};
            }
            return air ? {} : {warhead: "shell"};
        },
    };
}
