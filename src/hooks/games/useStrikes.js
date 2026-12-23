// The strikes the player can see, grouped by target, with what can still stop each inbound one.
import {useRef} from "react";
import {alliedSlots, defenseRange, haversine, inTerritory, UNITS} from "../../models/worlds/World.js";
import {strikesByTarget} from "../../utils/strikes/StrikeUtility.js";

export function useStrikes({w, mySlot, projectiles}) {
    // Which batteries reach a target changes slowly, so it is worked out once per game second.
    const reachRef = useRef({second: -1, byTarget: new Map()});

    const targets = new Map();
    for (const c of w.cities) targets.set(c.id, c);
    for (const u of w.units) targets.set(u.id, u);
    const {inbound, outbound} = strikesByTarget({
        projectiles,
        targets,
        mySlot,
        ownsPoint: (lng, lat) => inTerritory(w, mySlot, lng, lat),
    });

    const second = Math.floor(w.time);
    if (reachRef.current.second !== second) reachRef.current = {second, byTarget: new Map()};
    const {byTarget} = reachRef.current;
    let batteries = null;
    for (const g of inbound) {
        if (!byTarget.has(g.key)) {
            const friends = new Set([mySlot, ...alliedSlots(w, mySlot)]);
            batteries ??= w.units
                .filter((u) => friends.has(u.slot) && u.hp > 0 && UNITS[u.type].kind === "defense")
                .map((u) => ({lng: u.lng, lat: u.lat, km: defenseRange(w, u)}));
            byTarget.set(g.key, batteries.filter((b) => haversine(b.lng, b.lat, g.lng, g.lat) <= b.km).length);
        }
        g.batteries = byTarget.get(g.key);
        g.interceptors = w.interceptors.filter((it) => it.slot === mySlot && g.ids.includes(it.targetId)).length;
    }
    return {inbound, outbound, aimedAt: new Set(inbound.map((g) => g.targetId))};
}
