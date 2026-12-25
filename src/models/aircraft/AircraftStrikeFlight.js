// Strike runs, the fighters escorting a bomber group, and their flight home.
import {STRIKE, UNITS} from "../../constants/games/GameConstants.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {findTarget, idMapOf, nearestEnemyTarget} from "../combat/Combat.js";
import {atWar} from "../worlds/WorldQueries.js";
import {advance, bearingTo, hangarCapOf, polarFrom, recordTrail, slew} from "./AircraftSteering.js";

// Flies a strike or escort plane home and back into the hangar. If the base is gone, the plane is lost.
function recoverToBase(u, def, home, dt) {
    u.targetId = null;
    if (!home || home.hp <= 0) {
        u.hp = 0;
        u.face = null;
        return;
    }
    if (haversine(u.lng, u.lat, home.lng, home.lat) <= STRIKE.recoverKm) {
        const cap = hangarCapOf(home.type, u.type);
        if ((home.hangar?.[u.type] || 0) < cap) home.hangar[u.type] = (home.hangar[u.type] || 0) + 1;
        u.hp = 0;
        return;
    }
    advance(u, bearingTo(u, home), def.airSpeed, def.turnRate, dt);
}

// Flies to the target and stays in range so the fire phase can shoot (u.targetId). It heads home after
// STRIKE.maxPasses shots, or when the target dies or the war ends.
export function flyStrike(w, u, def, dt) {
    const m = u.mission;
    const sp = def.airSpeed,
        tr = def.turnRate;
    u.vis = Math.min(1, (u.vis || 0) + dt / 0.8);
    u.alt = slew(u.alt, 1, dt / 1.5);
    if ((u.alt || 0) > 0.02) recordTrail(u, dt);
    const units = idMapOf(w.units);
    if (m.phase !== "rtb") {
        const cities = idMapOf(w.cities);
        let t = findTarget(w, m.targetId, {cities, units});
        if (t && t.alive) {
            m.tx = t.lng;
            m.ty = t.lat;
            m.tslot = t.slot;
        } // remember the run-in for re-tasking
        // If the target died, pick the nearest target of the same enemy while passes remain and the war
        // is still on; otherwise head home.
        if (
            (!t || !t.alive || !atWar(w, u.slot, t.slot)) &&
            (m.passes || 0) < STRIKE.maxPasses &&
            m.tx != null &&
            m.tslot != null &&
            atWar(w, u.slot, m.tslot)
        ) {
            const foe = nearestEnemyTarget(w, {slot: u.slot, lng: m.tx, lat: m.ty}, STRIKE.reacquireKm, {
                includeAircraft: false,
                onlySlot: m.tslot,
            });
            if (foe) {
                m.targetId = foe.id;
                t = findTarget(w, m.targetId, {cities, units});
            }
        }
        if (!t || !t.alive || !atWar(w, u.slot, t.slot) || (m.passes || 0) >= STRIKE.maxPasses) {
            m.phase = "rtb";
        } else {
            u.targetId = m.targetId;
            const isAir = t.kind === "unit" && !!UNITS[t.ref.type]?.airSpeed;
            const engageKm = isAir ? STRIKE.a2aRangeKm : Math.max(def.range, STRIKE.loiterKm);
            const rng = haversine(u.lng, u.lat, t.lng, t.lat);
            if (isAir || rng > engageKm * 0.8)
                advance(u, bearingTo(u, t), sp, tr, dt); // run in / close on the jet
            else advance(u, bearingTo(u, t) + Math.PI / 2, sp * 0.7, tr, dt); // tight overhead loiter
            return;
        }
    }
    recoverToBase(u, def, units.get(m.homeId), dt);
}

// A fighter flying with a bomber group, shooting at enemy planes in range. When every bomber is down or
// home, it heads home too.
export function flySortieEscort(w, u, def, dt) {
    const m = u.mission;
    const sp = def.airSpeed,
        tr = def.turnRate;
    u.vis = Math.min(1, (u.vis || 0) + dt / 0.8);
    u.alt = slew(u.alt, 1, dt / 1.5);
    if ((u.alt || 0) > 0.02) recordTrail(u, dt);
    let lead = null,
        leadD = Infinity;
    for (const b of w.units) {
        if (b.hp > 0 && b.type === "bomber" && b.mission?.sortieId === m.sortieId) {
            const d = haversine(u.lng, u.lat, b.lng, b.lat);
            if (d < leadD) {
                leadD = d;
                lead = b;
            }
        }
    }
    // Opportunistic air-to-air: lock the closest enemy jet in range (fire phase fires).
    const foe = nearestEnemyTarget(w, u, STRIKE.a2aRangeKm, {includeCities: false, includeGround: false});
    u.targetId = foe ? foe.id : null;
    if (lead) {
        const escorts = Math.max(1, STRIKE.escortsPerSortie);
        const ang = ((m.idx || 0) / escorts) * 2 * Math.PI + Math.PI / 2;
        const fp = polarFrom(lead, 26, ang);
        u.alt = Math.max(0.5, lead.alt || 0);
        advance(u, bearingTo(u, fp), clamp(haversine(u.lng, u.lat, fp.lng, fp.lat) * 1.4, sp * 0.4, sp), tr * 1.6, dt);
        return;
    }
    recoverToBase(u, def, idMapOf(w.units).get(m.homeId), dt);
}
