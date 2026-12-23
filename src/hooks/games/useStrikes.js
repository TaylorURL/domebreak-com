// The strikes the player can see, grouped by target, with what can still stop each inbound one.
import {useRef} from "react";
import {haversine, inTerritory, unitVisibleTo} from "../../models/worlds/World.js";
import {friendlyBatteries, strikesByTarget} from "../../utils/strikes/StrikeUtility.js";

// Seconds of game time the strikes stay on show after the last one lands.
const LINGER_SEC = 10;

// Only the cities and units something is flying at, not all 2,500 of them.
function targetsOf(w, projectiles) {
    const wanted = new Set();
    for (const p of projectiles) wanted.add(p.targetId);
    const targets = new Map();
    if (!wanted.size) return targets;
    for (const u of w.units) if (wanted.has(u.id)) targets.set(u.id, u);
    for (const c of w.cities) {
        if (targets.size === wanted.size) break;
        if (wanted.has(c.id)) targets.set(c.id, c);
    }
    return targets;
}

export function useStrikes({
    w,
    mySlot,
    projectiles,
    // Cities never move and are always on the map, so only units can slip out of sight.
    sees = (t) => !t.type || unitVisibleTo(w, mySlot, t),
    lastSeen = () => null,
}) {
    // Which batteries reach a target changes slowly, so it is worked out once per game second.
    const reachRef = useRef({second: -1, byTarget: new Map()});
    const lastRef = useRef(-Infinity);

    const {inbound, outbound} = strikesByTarget({
        projectiles,
        targets: targetsOf(w, projectiles),
        mySlot,
        ownsPoint: (lng, lat) => inTerritory(w, mySlot, lng, lat),
        sees,
        lastSeen,
    });

    const second = Math.floor(w.time);
    if (reachRef.current.second !== second) reachRef.current = {second, byTarget: new Map()};
    const {byTarget} = reachRef.current;
    let batteries = null;
    for (const g of inbound) {
        if (!byTarget.has(g.key)) {
            batteries ??= friendlyBatteries(w, mySlot);
            const reaches = (b) => {
                const km = haversine(b.lng, b.lat, g.lng, g.lat);
                return km <= b.km && km >= b.minKm;
            };
            byTarget.set(g.key, batteries.filter(reaches).length);
        }
        g.batteries = byTarget.get(g.key);
        g.interceptors = w.interceptors.filter((it) => it.slot === mySlot && g.ids.includes(it.targetId)).length;
    }
    if (inbound.length || outbound.length) lastRef.current = w.time;
    return {
        inbound,
        outbound,
        aimedAt: new Set(inbound.map((g) => g.targetId)),
        active: w.time - lastRef.current < LINGER_SEC,
    };
}
