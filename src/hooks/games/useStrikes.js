// The strikes the player can see, grouped by target, with what can still stop each inbound one.
import {useRef} from "react";
import {inTerritory, unitVisibleTo} from "../../models/worlds/World.js";
import {canStop, friendlyBatteries, pathAhead, strikesByTarget} from "../../utils/strikes/StrikeUtility.js";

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
    // How many batteries can stop each strike, as {count, at}. It changes slowly, so each is worked out once per
    // game second, and only one strike is brought up to date at a time.
    const reachRef = useRef(new Map());
    const lastRef = useRef(-Infinity);

    const {inbound, outbound} = strikesByTarget({
        projectiles,
        targets: targetsOf(w, projectiles),
        mySlot,
        ownsPoint: (lng, lat) => inTerritory(w, mySlot, lng, lat),
        sees,
        lastSeen,
    });

    const reach = new Map();
    let stale = null;
    for (const g of inbound) {
        const known = reachRef.current.get(g.key);
        if (!known) continue;
        reach.set(g.key, known);
        const age = Math.abs(w.time - known.at);
        if (age >= 1 && (!stale || age > stale.age)) stale = {key: g.key, age};
    }
    let batteries = null;
    for (const g of inbound) {
        if (!reach.has(g.key) || stale?.key === g.key) {
            batteries ??= friendlyBatteries(w, mySlot);
            // Nobody fires at a missile whose target is gone.
            const missiles = g.target ? projectiles.filter((p) => g.ids.includes(p.id)) : [];
            const flights = missiles.map((p) => ({p, path: pathAhead(p)}));
            const count = batteries.filter((b) => flights.some(({p, path}) => canStop(b, p, path))).length;
            reach.set(g.key, {count, at: w.time});
        }
        g.batteries = reach.get(g.key).count;
        g.interceptors = w.interceptors.filter((it) => it.slot === mySlot && g.ids.includes(it.targetId)).length;
    }
    reachRef.current = reach;
    if (inbound.length || outbound.length) lastRef.current = w.time;
    return {
        inbound,
        outbound,
        aimedAt: new Set(inbound.map((g) => g.targetId)),
        active: w.time - lastRef.current < LINGER_SEC,
    };
}
