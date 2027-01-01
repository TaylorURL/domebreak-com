// Missile launch, flight, impact and MIRV splits. findTarget lives here too, since all of them look up
// cities and units the same way.
import {bearing, geoDest, haversine, interpGC, withinKm} from "../../utils/geo/GeodesicUtility.js";
import {BLAST, FALLOUT, LEADERSHIP, MISSILE_SPEED, UNITS, WARHEADS} from "../../constants/games/GameConstants.js";
import {nextId, rand} from "../worlds/WorldState.js";
import {atWar, sharedSensedBy} from "../worlds/WorldQueries.js";
import {clamp01} from "../../utils/math/MathUtility.js";
import {byId} from "../../utils/collections/CollectionUtility.js";
import {jitter, randRange} from "../../utils/math/RandomUtility.js";

// An id lookup cached per array in a WeakMap, kept out of saves. Arrays only grow or get replaced, so
// new entries are added from the old length and a replaced array builds a new map.
const _idIdx = new WeakMap();

export function idMapOf(arr) {
    let e = _idIdx.get(arr);
    if (!e) _idIdx.set(arr, (e = {len: 0, map: new Map()}));
    for (let i = e.len; i < arr.length; i++) e.map.set(arr[i].id, arr[i]);
    e.len = arr.length;
    return e.map;
}

// Clears an array's cached lookup. embark and scrapUnit, the only code that removes units in place,
// must call it.
export function idMapInvalidate(arr) {
    _idIdx.delete(arr);
}

// Id lookups for cities and units. Without them, findTarget scans every city and unit for each missile and
// slows the tick in big wars. One-off callers like the UI just use the scan.
export function targetIndexOf(w) {
    return {cities: idMapOf(w.cities), units: idMapOf(w.units)};
}

// Looks up a target id as {kind, ref, slot, alive, lng, lat}, city or unit. Pass targetIndexOf(w) as
// `idx` in tick loops to skip the scan.
export function findTarget(w, id, idx) {
    const c = idx ? idx.cities.get(id) : byId(w.cities, id);
    if (c)
        return {
            kind: "city",
            ref: c,
            slot: c.slot,
            get alive() {
                return c.alive;
            },
            lng: c.lng,
            lat: c.lat,
        };
    const u = idx ? idx.units.get(id) : byId(w.units, id);
    if (u)
        return {
            kind: "unit",
            ref: u,
            slot: u.slot,
            get alive() {
                return u.hp > 0;
            },
            lng: u.lng,
            lat: u.lat,
        };
    return null;
}

// The nearest enemy city or unit in range that `u` may attack, skipping the bunker. `opts` limits the
// kind of target, and `opts.onlySlot` limits it to one nation.
export function nearestEnemyTarget(w, u, radiusKm, opts = {}) {
    const {includeCities = true, includeGround = true, includeAircraft = true, onlySlot = null} = opts;
    const slotOk = (slot) => (onlySlot == null || slot === onlySlot) && atWar(w, u.slot, slot);
    let best = null,
        bestD = radiusKm;
    if (includeCities)
        for (const c of w.cities) {
            if (!c.alive || !slotOk(c.slot)) continue;
            const d = haversine(u.lng, u.lat, c.lng, c.lat);
            if (d < bestD) {
                bestD = d;
                best = {id: c.id, kind: "city", slot: c.slot, lng: c.lng, lat: c.lat};
            }
        }
    for (const e of w.units) {
        if (e.hp <= 0 || e.slot === u.slot || e.type === "bunker" || !slotOk(e.slot)) continue;
        const air = !!UNITS[e.type].airSpeed;
        if (air ? !includeAircraft : !includeGround) continue;
        const d = haversine(u.lng, u.lat, e.lng, e.lat);
        if (d < bestD) {
            bestD = d;
            best = {id: e.id, kind: "unit", slot: e.slot, lng: e.lng, lat: e.lat};
        }
    }
    return best;
}

// The nearest enemy ground unit that can move (not ships, planes or buildings) within range of `u`.
// stepMovement stops marching troops when they meet one.
export function nearestGroundContact(w, u, radiusKm) {
    let best = null,
        bestD = radiusKm;
    for (const e of w.units) {
        if (e.hp <= 0 || e.slot === u.slot) continue;
        const ed = UNITS[e.type];
        if (ed.domain !== "land" || !ed.landSpeed) continue;
        if (!atWar(w, u.slot, e.slot)) continue;
        const d = haversine(u.lng, u.lat, e.lng, e.lat);
        if (d < bestD) {
            bestD = d;
            best = e;
        }
    }
    return best;
}

// The nearest enemy ship in range, for ship-to-ship fights. A submarine counts only for a ship with
// sonar (asw) within its sonarKm.
export function nearestNavalContact(w, u, radiusKm) {
    const ud = UNITS[u.type];
    let best = null,
        bestD = radiusKm;
    for (const e of w.units) {
        if (e.hp <= 0 || e.slot === u.slot) continue;
        const ed = UNITS[e.type];
        if (ed.domain !== "sea") continue;
        if (!atWar(w, u.slot, e.slot)) continue;
        const d = haversine(u.lng, u.lat, e.lng, e.lat);
        if (d >= bestD) continue;
        if (ed.submarine && !(ud.asw && d <= (ud.sonarKm || 0))) continue; // still submerged as far as this hull knows
        bestD = d;
        best = e;
    }
    return best;
}

// A ship's anti-ship gun (surfaceDamage) hitting another ship, separate from its missiles. Damage lands
// at once with the usual hit and destroy events.
export function navalFire(w, unit, target) {
    const dmg = UNITS[unit.type].surfaceDamage || 0;
    target.hp = Math.max(0, target.hp - dmg);
    // Remember the attacker so a Defensive platform can return fire.
    target._threatBy = unit.id;
    target._threatT = w.time;
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: target.hp <= 0 ? "destroy" : "hit",
        kind: "unit",
        cityId: target.id,
        lng: target.lng,
        lat: target.lat,
        slot: unit.slot,
    });
}

// Moves an air-to-air missile one tick, aiming at the moving plane, and hits when it arrives. It can't
// be shot down and does no blast; the shooter is recorded so the target can fire back.
export function advanceHoming(w, p, dt, idx) {
    const target = findTarget(w, p.targetId, idx);
    if (!target || !target.alive) {
        p._dead = true;
        w.events.push({id: nextId(w, "e"), t: w.time, type: "fizzle", lng: p.lng, lat: p.lat, alt: p.altNorm ?? 0});
        return;
    }
    p.pLng = p.lng;
    p.pLat = p.lat;
    p.toLng = target.lng;
    p.toLat = target.lat;
    p.altNorm = target.kind === "unit" ? (target.ref.alt ?? 0.7) : 0;
    const d = haversine(p.lng, p.lat, target.lng, target.lat);
    const step = (p.speed ?? MISSILE_SPEED) * dt;
    if (d <= Math.max(step, 5)) {
        p.lng = target.lng;
        p.lat = target.lat;
        if (target.kind === "unit") {
            target.ref.hp -= p.damage;
            target.ref._threatBy = p.by;
            target.ref._threatT = w.time;
            const dead = target.ref.hp <= 0;
            if (dead) target.ref.hp = 0;
            w.events.push({
                id: nextId(w, "e"),
                t: w.time,
                type: dead ? "destroy" : "hit",
                kind: "unit",
                cityId: target.ref.id,
                lng: target.lng,
                lat: target.lat,
                slot: p.slot,
                muni: p.muni || "a2a",
            });
        }
        p._dead = true;
        return;
    }
    const brg = bearing(p.lng, p.lat, target.lng, target.lat);
    const nxt = geoDest(p.lng, p.lat, step, brg);
    p.lng = nxt[0];
    p.lat = nxt[1];
    p.travelled = (p.travelled || 0) + step;
    p.progress = Math.min(0.99, p.travelled / (p.dist || 1));
}

// Where an interceptor should aim to meet missile p, found by repeating a time-to-meet guess a few times.
// If the interceptor is too slow, it aims at the impact point.
export function leadInterceptPoint(it, p) {
    const pursuerSpeed = it.speed || 1;
    const tgtSpeed = p.speed ?? MISSILE_SPEED;
    const total = p.dist || 1;
    let tau = haversine(it.lng, it.lat, p.lng, p.lat) / pursuerSpeed;
    let aim = [p.lng, p.lat];
    for (let k = 0; k < 4; k++) {
        const f = Math.min(1, p.progress + (tgtSpeed * tau) / total);
        aim = trackPoint(p, f);
        tau = haversine(it.lng, it.lat, aim[0], aim[1]) / pursuerSpeed;
    }
    return aim;
}

// A missile's ground position at flight fraction f, with MIRVs bowed sideways via geoDest, which stays
// valid over the poles. The tick and the sky drawing share it, so they always match.
export function trackPoint(p, f) {
    const base = interpGC(p.fromLng, p.fromLat, p.toLng, p.toLat, f);
    if (!p.spreadKm) return base;
    const ahead = interpGC(p.fromLng, p.fromLat, p.toLng, p.toLat, Math.min(1, f + 0.02));
    const brg = bearing(base[0], base[1], ahead[0], ahead[1]);
    // Perpendicular offset peaking mid-flight, zero at release and at impact.
    const off = p.spreadKm * Math.sin(Math.PI * clamp01(f));
    return geoDest(base[0], base[1], off, brg - 90);
}

// Fires one missile at a target and records who saw the launch. For aircraft, `opts.muni` picks the sky
// icon and `opts.homing` makes it chase a moving plane.
export function launch(w, unit, target, warhead, opts = {}) {
    const udef = UNITS[unit.type];
    const dist = haversine(unit.lng, unit.lat, target.lng, target.lat);
    const seenBy = [unit.slot];
    // Only nations with units have sensors, so check just those, not the ~200 neutrals with none.
    const slotsWithUnits = new Set();
    for (const u of w.units) if (u.hp > 0) slotsWithUnits.add(u.slot);
    for (const nn of w.nations) {
        if (!nn.alive || nn.slot === unit.slot || !slotsWithUnits.has(nn.slot)) continue;
        if (sharedSensedBy(w, nn.slot, unit.lng, unit.lat)) seenBy.push(nn.slot);
    }
    // An orbital strike starts at the satellite's height (altStart), used by stepCombat in
    // WorldTickPhases.js and by SkyLayer. Ground launches leave it null and fly an arc.
    const altStart = udef.orbital ? (udef.orbitLift ? Math.min(1, udef.orbitLift) : 0.9) : undefined;
    w.projectiles.push({
        seenBy,
        id: nextId(w, "p"),
        slot: unit.slot,
        type: unit.type,
        by: unit.id, // firing unit — lets a Defensive victim retaliate against its attacker
        ...(opts.muni ? {muni: opts.muni} : {}),
        ...(opts.homing ? {homing: true} : {}),
        warhead: warhead || "standard",
        damage: udef.damage * (WARHEADS[warhead] || WARHEADS.standard).dmgMult,
        // Evasion from the launcher plus the warhead; stepCombat subtracts it from the interceptor's hit
        // chance.
        evasion: (udef.evasion ?? 0) + (WARHEADS[warhead]?.evasion ?? 0),
        // Boost-glide rounds (HGV) overspeed the platform's baseline; speedMult is
        // data-driven on the warhead so a hypersonic payload is fast whatever fires it.
        speed: (udef.speed ?? MISSILE_SPEED) * (WARHEADS[warhead]?.speedMult ?? 1),
        tried: [],
        altNorm: altStart ?? 0,
        ...(altStart != null ? {altStart} : {}),
        fromLng: unit.lng,
        fromLat: unit.lat,
        toLng: target.lng,
        toLat: target.lat,
        lng: unit.lng,
        lat: unit.lat,
        targetId: target.ref.id,
        dist,
        travelled: 0,
        progress: 0,
    });
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: "launch",
        lng: unit.lng,
        lat: unit.lat,
        slot: unit.slot,
        tgtSlot: target.slot,
        seen: [...seenBy],
    });
}

// Only a direct hit from a LEADERSHIP.bunkerKillWarheads warhead destroys the bunker; other hits send an
// event with `shielded:1`. Callers return right after instead of applying damage.
function resolveBunkerStrike(w, ref, warhead, slot) {
    const lethal = warhead != null && LEADERSHIP.bunkerKillWarheads.includes(warhead);
    if (lethal) ref.hp = 0;
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: lethal ? "destroy" : "hit",
        kind: "unit",
        cityId: ref.id,
        lng: ref.lng,
        lat: ref.lat,
        slot,
        bunker: 1,
        ...(lethal ? {} : {shielded: 1}),
    });
}

// Ground units hit their target right away instead of firing a missile that could be shot down. They
// send the same hit and destroy events as resolveHit.
export function directFire(w, unit, target) {
    // The bunker is immune to ground fire — it can only be captured, or vaporized by
    // a direct thermonuclear strike. A tank round bounces off.
    if (target.kind === "unit" && target.ref.type === "bunker") {
        resolveBunkerStrike(w, target.ref, null, unit.slot);
        return;
    }
    const dmg = UNITS[unit.type].damage || 0;
    target.ref.hp -= dmg;
    // Remember the attacker so a Defensive unit can return fire (see autoAcquireTarget).
    if (target.kind === "unit") {
        target.ref._threatBy = unit.id;
        target.ref._threatT = w.time;
    }
    const dead = target.ref.hp <= 0;
    if (dead) {
        target.ref.hp = 0;
        if (target.kind === "city") target.ref.alive = false;
    }
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: dead ? "destroy" : "hit",
        kind: target.kind,
        cityId: target.ref.id,
        lng: target.lng,
        lat: target.lat,
        slot: unit.slot,
    });
}

// Damages every unit within blastKm, friend or foe, less toward the edge. Skips the direct target,
// cluster sub-warheads and cities.
function applyBlast(w, p, lng, lat, excludeId) {
    const bk = WARHEADS[p.warhead]?.blastKm || 0;
    if (bk <= 0 || p.sub) return;
    const peak = p.damage * BLAST.aoeShare;
    for (const u of w.units) {
        // The bunker is blast-proof — only a direct thermonuclear hit (or capture)
        // can take it down, never a near-miss shockwave.
        if (u.hp <= 0 || u.id === excludeId || u.type === "bunker") continue;
        if (!withinKm(lng, lat, u.lng, u.lat, bk)) continue;
        const d = haversine(lng, lat, u.lng, u.lat);
        const dmg = peak * (1 - (1 - BLAST.edgeFrac) * (d / bk));
        if (dmg <= 0) continue;
        u.hp -= dmg;
        if (u.hp <= 0) {
            u.hp = 0;
            w.events.push({
                id: nextId(w, "e"),
                t: w.time,
                type: "destroy",
                kind: "unit",
                cityId: u.id,
                lng: u.lng,
                lat: u.lat,
                slot: p.slot,
            });
        }
    }
}

// A missile landing: damages the target, destroys it at 0 hp, spreads the blast and sends an event.
export function resolveHit(w, p, idx) {
    const target = findTarget(w, p.targetId, idx);
    // The warhead goes off here even if the target is gone, so blast and fallout come before the fizzle
    // check.
    const gzLng = target ? target.lng : p.toLng,
        gzLat = target ? target.lat : p.toLat;
    if (FALLOUT.warheads.includes(p.warhead)) spawnFallout(w, gzLng, gzLat, p.slot);
    applyBlast(w, p, gzLng, gzLat, target && target.kind === "unit" ? target.ref.id : null);
    if (!target || !target.alive) {
        w.events.push({id: nextId(w, "e"), t: w.time, type: "fizzle", lng: p.toLng, lat: p.toLat});
        return;
    }
    // A direct hit on the bunker, so resolveBunkerStrike's thermonuclear rule applies.
    if (target.kind === "unit" && target.ref.type === "bunker") {
        resolveBunkerStrike(w, target.ref, p.warhead, p.slot);
        return;
    }
    target.ref.hp -= p.damage;
    if (target.kind === "unit") {
        target.ref._threatBy = p.by;
        target.ref._threatT = w.time;
    }
    const dead = target.ref.hp <= 0;
    if (dead) {
        target.ref.hp = 0;
        if (target.kind === "city") target.ref.alive = false;
    }
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: dead ? "destroy" : "hit",
        kind: target.kind,
        cityId: target.ref.id,
        lng: target.lng,
        lat: target.lat,
        slot: p.slot,
        ...(p.muni ? {muni: p.muni} : {}),
    });
}

// Adds a fallout cloud to w.effects; the tick moves it and applies its damage. No randomness, so replays
// match.
export function spawnFallout(w, lng, lat, slot) {
    if (!w.effects) w.effects = []; // legacy saves omit the effects array
    w.effects.push({
        id: nextId(w, "fx"),
        type: "fallout",
        lng,
        lat,
        radiusKm: FALLOUT.radiusKm,
        age: 0,
        slot,
    });
    w.events.push({id: nextId(w, "e"), t: w.time, type: "fallout", lng, lat, slot});
}

// Splits a cluster missile into subCount warheads: primaryShare hit the main target and the rest hit
// nearby enemies, or the main target if none are close.
export function mirvSplit(w, p, idx) {
    const cwh = WARHEADS[p.warhead];
    const primary = findTarget(w, p.targetId, idx);
    if (!primary || !primary.alive) return;
    const count = cwh.subCount || 8,
        radius = cwh.splash || 240;
    const nearby = [];
    for (const c of w.cities) {
        if (!c.alive || c.id === primary.ref.id || !atWar(w, p.slot, c.slot)) continue;
        if (withinKm(primary.lng, primary.lat, c.lng, c.lat, radius)) nearby.push(c);
    }
    for (const u of w.units) {
        if (u.hp <= 0 || u.id === primary.ref.id || !atWar(w, p.slot, u.slot)) continue;
        if (withinKm(primary.lng, primary.lat, u.lng, u.lat, radius)) nearby.push(u);
    }
    const subs = [];
    for (let i = 0; i < count; i++) {
        const primaries = Math.ceil(count * (cwh.primaryShare ?? 0.5));
        const alt = i >= primaries && nearby.length ? nearby[(i - primaries) % nearby.length] : null;
        const tgt = alt || primary.ref;
        // Small aim scatter so the sub trajectories visibly diverge on the way down.
        const jLng = jitter(rand(w), 0.5),
            jLat = jitter(rand(w), 0.5);
        const dist = Math.max(20, haversine(p.lng, p.lat, tgt.lng + jLng, tgt.lat + jLat));
        // Each warhead gets its own sideways curve, so the group fans out and then closes on the target.
        const lane = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
        subs.push({
            id: nextId(w, "p"),
            slot: p.slot,
            type: p.type,
            warhead: p.warhead,
            sub: true,
            evasion: p.evasion ?? 0,
            spreadKm: lane * (cwh.spread || 0) * randRange(rand(w), 0.7, 0.6),
            seenBy: [...(p.seenBy || [])],
            damage: p.damage * (cwh.subDmgFrac ?? 0.25),
            speed: p.speed ?? MISSILE_SPEED,
            tried: [],
            altStart: p.altNorm ?? 0.8,
            altNorm: p.altNorm ?? 0.8,
            fromLng: p.lng,
            fromLat: p.lat,
            toLng: tgt.lng + jLng,
            toLat: tgt.lat + jLat,
            lng: p.lng,
            lat: p.lat,
            targetId: tgt.id,
            dist,
            travelled: 0,
            progress: 0,
        });
    }
    w.projectiles.push(...subs);
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: "mirv",
        lng: p.lng,
        lat: p.lat,
        alt: p.altNorm ?? 0.8,
        seen: [...(p.seenBy || [])],
    });
}
