// The movement phase: units pick targets, move and fire.
import {STRIKE, UNITS} from "../../constants/games/GameConstants.js";
import {initialWarhead} from "../warheads/Warhead.js";
import {isAttacker} from "../units/Unit.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {nationOf} from "./WorldState.js";
import {airborne, atWar} from "./WorldQueries.js";
import {
    directFire,
    findTarget,
    launch,
    navalFire,
    nearestEnemyTarget,
    nearestGroundContact,
    nearestNavalContact,
    targetIndexOf,
} from "../combat/Combat.js";
import {flyAircraft, launchStrikeSortie, runAirbase, steamShip} from "../aircraft/Aircraft.js";
import {stepFormations} from "../fleets/Formation.js";
import {ensureProd} from "../production/ProductionLine.js";

// Hostile picks the nearest visible enemy in `scanKm`; Defensive only targets its last
// attacker. Runs every STRIKE.reacquireSec and sets `u.targetId`.
function autoAcquireTarget(w, u, idx, now, scanKm, scanOpts) {
    if (u.targetId != null || now - (u._acqT ?? -1e9) < STRIKE.reacquireSec) return;
    u._acqT = now;
    if ((u.stance || "defensive") === "hostile") {
        const t = nearestEnemyTarget(w, u, scanKm, scanOpts);
        if (t) u.targetId = t.id;
    } else if (u._threatBy != null && now - (u._threatT ?? -1e9) <= STRIKE.threatMemorySec) {
        const a = idx.units.get(u._threatBy);
        if (a && a.hp > 0 && atWar(w, u.slot, a.slot)) u.targetId = a.id;
        else u._threatBy = null;
    }
}

// The airstrip keeps sending bombers at its target each time it reloads, until the target
// dies, leaves the war, or the order is cancelled.
function airbaseSortie(w, base, def, idx, dt, now) {
    base.sortieCd = Math.max(0, (base.sortieCd || 0) - dt);
    // Bombers strike ground and cities — a Hostile strip doesn't scramble a heavy
    // package to chase enemy jets (its own CAP handles those).
    autoAcquireTarget(w, base, idx, now, def.sortieKm, {includeAircraft: false});
    if (base.targetId == null) return;
    const t = findTarget(w, base.targetId, idx);
    if (!t || !t.alive || !atWar(w, base.slot, t.slot)) {
        base.targetId = null;
        return;
    }
    if (base.sortieCd <= 0 && haversine(base.lng, base.lat, t.lng, t.lat) <= def.sortieKm) {
        launchStrikeSortie(w, base, base.targetId);
    }
}

// Phase 2: units move, and fire at their target once it's in range and they've reloaded.
export function stepMovement(w, dt) {
    const now = w.time;
    // Lookups built once per tick so each unit doesn't search the whole world.
    // Planes launched mid-tick are missing, which is safe because hp is checked at use.
    const idx = targetIndexOf(w);
    const basedAircraft = new Map();
    for (const u of w.units) {
        if (!u.baseId) continue;
        let arr = basedAircraft.get(u.baseId);
        if (!arr) basedAircraft.set(u.baseId, (arr = []));
        arr.push(u);
    }
    for (const u of w.units) {
        if (u.hp <= 0) continue;
        u.cooldown = Math.max(0, u.cooldown - dt);
        const def = UNITS[u.type];
        // Satellites keep their latitude and circle east, so they pass over everything on it.
        // Longitude wraps at ±180.
        if (def.orbital && def.orbitSpeedDegPerSec) {
            let lng = u.lng + def.orbitSpeedDegPerSec * dt;
            if (lng > 180) lng -= 360;
            else if (lng < -180) lng += 360;
            u.lng = lng;
        }
        if (def.wing) runAirbase(w, u, dt, basedAircraft.get(u.id));
        if (def.sortieKm) airbaseSortie(w, u, def, idx, dt, now);
        // A patrolling plane with a target leaves on a strike; a Defensive one only to hit back.
        // Runs before flyAircraft so the strike starts this tick.
        if (def.airSpeed && u.baseId && isAttacker(def) && !u.mission) {
            autoAcquireTarget(w, u, idx, now, Math.max(def.radarKm || 0, STRIKE.a2aRangeKm));
            if (u.targetId != null)
                u.mission = {role: "strike", targetId: u.targetId, homeId: u.baseId, phase: "outbound", passes: 0};
        }
        // Ground units stop and fight enemy ground units in range, so armies don't walk
        // through each other. Their attack order is kept in _orderTarget and restored after.
        let contactHold = false;
        if (def.targets === "land" && isAttacker(def)) {
            const contact = nearestGroundContact(w, u, def.range);
            if (contact) {
                if (u._contactId == null) u._orderTarget = u.targetId ?? null;
                u._contactId = contact.id;
                u.targetId = contact.id;
                contactHold = true;
            } else if (u._contactId != null) {
                u.targetId = u._orderTarget ?? null;
                u._contactId = null;
                u._orderTarget = null;
            }
        }
        // Ships fire their guns at the nearest enemy ship in surfaceKm without stopping.
        // The guns are separate from missiles, so u.targetId isn't touched.
        if (def.surfaceKm && def.surfaceDamage) {
            u.navalCd = Math.max(0, (u.navalCd || 0) - dt);
            const foe = nearestNavalContact(w, u, def.surfaceKm);
            if (foe && u.navalCd <= 0) {
                navalFire(w, u, foe);
                u.navalCd = def.surfaceReload || def.reload || 1;
            }
        }
        if ((def.navalSpeed || def.landSpeed) && u.dest && !contactHold) steamShip(u, def, dt);
        else if (def.airSpeed && u.baseId) {
            // Flight runs in slices of 80 ms or less, so planes turn smoothly at high game
            // speed. The home base is looked up once, not per slice.
            const home = idx.units.get(u.baseId);
            const base = home && home.hp > 0 ? home : null;
            let rem = dt;
            while (rem > 1e-6 && u.hp > 0) {
                const h = Math.min(0.08, rem);
                flyAircraft(w, u, def, h, base);
                rem -= h;
            }
        }
        // Shoot-and-scoot: a road-mobile warhead platform (the TEL) holds fire while
        // it has a march destination — it must halt to launch.
        if (
            isAttacker(def) &&
            !def.wing &&
            u.targetId &&
            u.cooldown <= 0 &&
            airborne(u) &&
            !(def.warheads && def.landSpeed && u.dest)
        ) {
            const t = findTarget(w, u.targetId, idx);
            if (!t || !t.alive || !atWar(w, u.slot, t.slot)) {
                u.targetId = null;
                continue;
            }
            const n = nationOf(w, u.slot);
            // Planes fire from close in, a bit farther against other planes. Everything else
            // fires at full range. The munition tag picks the sprite and homing.
            const tgtAir = t.kind === "unit" && !!UNITS[t.ref.type]?.airSpeed;
            const reach = def.airSpeed
                ? tgtAir
                    ? STRIKE.a2aRangeKm
                    : Math.max(def.range, STRIKE.loiterKm)
                : def.range;
            if (haversine(u.lng, u.lat, t.lng, t.lat) <= reach) {
                ensureProd(n);
                if (def.targets === "land") {
                    // Ground fire hits at once and can't be shot down. Troops firing on a city they
                    // could take don't damage it; Occupation.js speeds up the capture instead.
                    if (!(def.capture && t.kind === "city")) directFire(w, u, t);
                    u.cooldown = def.reload;
                } else {
                    // Missile units use up warheads and can't fire when out. Planes and
                    // ships use their own ammo.
                    const _wh = def.warheads ? u.warhead || initialWarhead(u.type) : "standard";
                    if (!def.warheads || (n.ammo[_wh] || 0) > 0) {
                        if (def.warheads) n.ammo[_wh] -= 1;
                        const muni = def.airSpeed ? (tgtAir ? "a2a" : "bomb") : null;
                        launch(w, u, t, _wh, muni ? {muni, homing: muni === "a2a"} : undefined);
                        u.cooldown = def.reload;
                        // A strike aircraft counts its passes so it breaks off and
                        // recovers after STRIKE.maxPasses (see flyStrike).
                        if (u.mission?.role === "strike") u.mission.passes = (u.mission.passes || 0) + 1;
                    }
                }
            }
        }
    }
    // Station-keeping runs last: the guides above have already advanced this tick,
    // so following hulls steam to a station off the guide's fresh position.
    stepFormations(w, dt, idx);
}
