// Turns world events into bursts for the map. The engine's hit events don't name the warhead, so the feed remembers
// what was in the air a tick earlier and matches each hit to the missile that made it.
import {BURSTS} from "./BurstPaintUtility.js";

const KIND_OF_WARHEAD = {cluster: "cluster", hgv: "hypersonic"};
// One target takes several cluster warheads within a moment; they share a burst.
const CLUSTER_GAP_MS = 700;

const spot = (e) => `${e.lng},${e.lat}`;

export function createBurstFeed() {
    let flights = [];
    const lastCluster = new Map(); // target id -> ms

    // The missile that made this hit, taken off the list so the next hit finds its own.
    const missileOf = (e, airborne) => {
        const i = flights.findIndex((p) => p.targetId === e.cityId && p.slot === e.slot && !airborne.has(p.id));
        return i < 0 ? null : flights.splice(i, 1)[0];
    };

    // `events` are the ones not read before, and `sees` says whether a MIRV split is shown. Each burst is
    // {id, lng, lat, kind, alt, aim, life}.
    return function read(w, events, now, sees = () => true) {
        const out = [];
        const add = (id, e, kind, alt = 0, aim) =>
            out.push({id, lng: e.lng, lat: e.lat, kind, alt, aim, life: BURSTS[kind].life + 30});
        if (events.length) {
            const airborne = new Set(w.projectiles.map((p) => p.id));
            // A nuclear strike leaves its fallout first and then hits, both at one spot.
            const nuclear = new Set();
            for (const e of events) {
                if (e.type === "intercept" || e.type === "miss" || (e.type === "mirv" && sees(e)))
                    add(e.id, e, e.type, e.alt || 0);
                else if (e.type === "fallout") {
                    nuclear.add(spot(e));
                    add(e.id, e, "nuclear");
                } else if (e.type === "hit" || e.type === "destroy") {
                    const p = missileOf(e, airborne);
                    const kind = KIND_OF_WARHEAD[p?.warhead];
                    if (kind === "cluster") {
                        if (now - (lastCluster.get(e.cityId) ?? -Infinity) >= CLUSTER_GAP_MS) {
                            lastCluster.set(e.cityId, now);
                            add(e.id, e, kind);
                        }
                    } else if (kind) {
                        const east = (e.lng - p.lng) * Math.cos((e.lat * Math.PI) / 180);
                        add(e.id, e, kind, 0, Math.atan2(east, e.lat - p.lat));
                    } else if (!nuclear.has(spot(e))) add(e.id, e, e.type);
                    // The mark over a destroyed unit; a city has its own ruin.
                    if (e.type === "destroy" && e.kind === "unit") add(`${e.id}-kill`, e, "kill");
                }
            }
            for (const [id, at] of lastCluster) if (now - at > CLUSTER_GAP_MS) lastCluster.delete(id);
        }
        flights = w.projectiles.map(({id, targetId, slot, warhead, lng, lat}) => ({
            id,
            targetId,
            slot,
            warhead,
            lng,
            lat,
        }));
        return out;
    };
}
