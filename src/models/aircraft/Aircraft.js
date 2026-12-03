// Ships moving along their routes, and aircraft at carriers and airstrips: hangar, takeoff, patrol and
// landing.
import {
    AIRSTRIP_RUNWAY,
    AWACS_ORBIT_KM,
    FIGHTER_ORBIT_BASE_KM,
    FIGHTER_ORBIT_STEP_KM,
    FLIGHT,
    HANGAR_SPEC,
    LAUNCH_GAP,
    PATROL_FIGHTER,
    PATROL_FUEL,
    STRIKE,
    UNITS,
} from "../../constants/games/GameConstants.js";
import {bearing, geoDest, haversine} from "../../utils/geo/GeodesicUtility.js";
import {nextId} from "../worlds/WorldState.js";
import {
    bearingTo,
    flyClimb,
    flyCruise,
    flyEscort,
    flyFerry,
    flyHold,
    flyLandingPhase,
    flyRotary,
    flySortieEscort,
    flyStrike,
    hangarCapOf,
    recordTrail,
} from "./AircraftFlight.js";

// WorldTick.js imports polarFrom from here to place new bases' runway icons.
export {polarFrom} from "./AircraftFlight.js";

// Shortest look-ahead for a unit's facing marker, in km, so even a slow ship's heading is readable.
const FACE_LOOKAHEAD_MIN_KM = 80;

// Moves a ship or ground unit along u.route, wrapping longitude at the dateline. `face` stays a fixed
// distance ahead, not on the waypoint, so the icon doesn't lose its heading on arrival.
export function steamShip(u, def, dt) {
    if (!u.dest) return;
    if (!u.route?.length) u.route = [{...u.dest}]; // no plotted route — steam straight at the mark
    const speed = def.navalSpeed || def.landSpeed;
    const lookKm = Math.max(FACE_LOOKAHEAD_MIN_KM, speed);
    let stepKm = speed * dt;
    // Recomputed from the current position, so after passing a waypoint it points down the new leg.
    const faceAlong = (toLng, toLat) => {
        const [flng, flat] = geoDest(u.lng, u.lat, lookKm, bearing(u.lng, u.lat, toLng, toLat));
        u.face = {lng: flng, lat: flat};
    };
    while (u.route.length) {
        const wp = u.route[0];
        const dx = ((wp.lng - u.lng + 540) % 360) - 180,
            dy = wp.lat - u.lat;
        const d = haversine(u.lng, u.lat, wp.lng, wp.lat);
        if (d <= stepKm || d < 1) {
            const fromLng = u.lng,
                fromLat = u.lat;
            u.lng = wp.lng;
            u.lat = wp.lat;
            u.route.shift();
            stepKm -= d;
            if (!u.route.length) {
                // Arrived — hold the final heading: park the marker the same
                // distance on along the approach bearing.
                u.dest = null;
                u.route = null;
                const [flng, flat] = geoDest(u.lng, u.lat, lookKm, bearing(fromLng, fromLat, u.lng, u.lat));
                u.face = {lng: flng, lat: flat};
                return;
            }
        } else {
            const f = stepKm / d;
            u.lng = ((u.lng + dx * f + 540) % 360) - 180;
            u.lat += dy * f;
            faceAlong(wp.lng, wp.lat); // from where the hull now IS, so the marker is exactly lookKm out
            return;
        }
    }
}

export {hangarCapOf};

// Sets up a base's hangar on first use. Planes already parked there become hangar counts and leave the
// unit list until they take off.
export function ensureHangar(w, base) {
    if (base.hangar) return;
    base.hangar = {...HANGAR_SPEC[base.type]};
    base.patrolSize = base.patrol ? 2 : 0; // a boolean patrol request means a two-ship CAP
    base.awacsPatrol = false;
    delete base.patrol;
    for (const u of w.units) {
        if (u.baseId === base.id && u.hp > 0 && u.phase === "ground") {
            const cap = hangarCapOf(base.type, u.type);
            if ((base.hangar[u.type] || 0) < cap) base.hangar[u.type] = (base.hangar[u.type] || 0) + 1;
            u.hp = 0;
        }
    }
}

// Materialize one aircraft out of stock onto the runway.
function launchOne(w, base, type) {
    const idx = w.units.filter((u) => u.baseId === base.id && u.hp > 0).length;
    base.hangar[type]--;
    const ad = UNITS[type];
    const jet = {
        id: nextId(w, "u"),
        slot: base.slot,
        type,
        lng: base.lng,
        lat: base.lat,
        hp: ad.hp,
        cooldown: 0,
        targetId: null,
        warhead: ad.kind === "offense" ? "standard" : null,
        baseId: base.id,
        phase: "takeoff",
        hdg: runwayAxis(base),
        alt: 0,
        vis: 0,
        _to: 0,
        fuel: ad.patrolFuel ?? PATROL_FUEL,
        orbitR: type === "awacs" ? AWACS_ORBIT_KM : FIGHTER_ORBIT_BASE_KM + (idx % 4) * FIGHTER_ORBIT_STEP_KM,
        orbitA: (idx % 8) * 0.8,
    };
    w.units.push(jet);
    base.op = jet.id;
    base.launchT = LAUNCH_GAP;
}

// Launches a transport, already in the air, to carry leaders between a city and the bunker ("shelter")
// or back ("release"). Returns it, or null if the hangar has none.
export function launchFerry(w, base, capId, bunkerId, mode = "shelter") {
    ensureHangar(w, base);
    if ((base.hangar.transport || 0) <= 0) return null;
    base.hangar.transport--;
    const ad = UNITS.transport;
    const jet = {
        id: nextId(w, "u"),
        slot: base.slot,
        type: "transport",
        lng: base.lng,
        lat: base.lat,
        hp: ad.hp,
        cooldown: 0,
        targetId: null,
        warhead: null,
        baseId: base.id,
        phase: "ferry",
        hdg: runwayAxis(base),
        alt: 1,
        vis: 0,
        fuel: Infinity,
        mission: {
            role: "leadershipFerry",
            mode,
            phase: "toPickup",
            capId,
            bunkerId,
            homeId: base.id,
            timer: 0,
            cargo: 0,
        },
    };
    w.units.push(jet);
    return jet;
}

// Launches one patrol fighter to escort a leader transport home and back. Returns it, or null if the
// hangar has none.
export function launchEscort(w, base, ferryId, idx) {
    ensureHangar(w, base);
    const ftype = PATROL_FIGHTER[base.type];
    if (!ftype || (base.hangar[ftype] || 0) <= 0) return null;
    base.hangar[ftype]--;
    const ad = UNITS[ftype];
    const jet = {
        id: nextId(w, "u"),
        slot: base.slot,
        type: ftype,
        lng: base.lng,
        lat: base.lat,
        hp: ad.hp,
        cooldown: 0,
        targetId: null,
        warhead: null,
        baseId: base.id,
        phase: "escort",
        hdg: runwayAxis(base),
        alt: 1,
        vis: 0,
        fuel: Infinity,
        mission: {role: "leadershipEscort", leadId: ferryId, homeId: base.id, idx: idx || 0},
    };
    w.units.push(jet);
    return jet;
}

// Launches bombers and fighter escorts (STRIKE limits) at a target, already in the air. Returns the
// bombers, or null if the hangar has none.
export function launchStrikeSortie(w, base, targetId) {
    ensureHangar(w, base);
    if ((base.hangar.bomber || 0) <= 0) return null;
    const sortieId = nextId(w, "so");
    const ra = runwayAxis(base);
    const bombers = [];
    for (let i = 0; i < STRIKE.bombersPerSortie && (base.hangar.bomber || 0) > 0; i++) {
        base.hangar.bomber--;
        const ad = UNITS.bomber;
        const jet = {
            id: nextId(w, "u"),
            slot: base.slot,
            type: "bomber",
            lng: base.lng,
            lat: base.lat,
            hp: ad.hp,
            cooldown: 0,
            targetId: null,
            warhead: "standard",
            baseId: base.id,
            phase: "sortie",
            hdg: ra,
            alt: 0.06,
            vis: 0,
            fuel: Infinity,
            stance: "hostile",
            mission: {role: "strike", targetId, homeId: base.id, sortieId, phase: "outbound", passes: 0},
        };
        w.units.push(jet);
        bombers.push(jet);
    }
    const escortType = "multirole";
    for (let i = 0; i < STRIKE.escortsPerSortie && (base.hangar[escortType] || 0) > 0; i++) {
        base.hangar[escortType]--;
        const ad = UNITS[escortType];
        w.units.push({
            id: nextId(w, "u"),
            slot: base.slot,
            type: escortType,
            lng: base.lng,
            lat: base.lat,
            hp: ad.hp,
            cooldown: 0,
            targetId: null,
            warhead: "standard",
            baseId: base.id,
            phase: "sortie",
            hdg: ra,
            alt: 0.06,
            vis: 0,
            fuel: Infinity,
            stance: "hostile",
            mission: {role: "sortieEscort", sortieId, homeId: base.id, idx: i},
        });
    }
    base.sortieCd = STRIKE.sortieCooldownSec;
    return bombers;
}

// Keeps the requested patrol in the air each tick, launching or recalling planes. `basedHere` is a
// prebuilt list of this base's planes and may include dead ones, so hp is checked.
export function runAirbase(w, base, dt, basedHere) {
    ensureHangar(w, base);
    if (base.op && !w.units.some((x) => x.id === base.op && x.hp > 0)) base.op = null;
    base.launchT = Math.max(0, (base.launchT || 0) - dt);
    const ftype = PATROL_FIGHTER[base.type];
    const based = basedHere ?? w.units.filter((u) => u.baseId === base.id);
    const fighters = based.filter((u) => u.hp > 0 && u.type === ftype);
    const awacses = based.filter((u) => u.hp > 0 && u.type === "awacs");
    const wantF = base.patrolSize || 0;
    const wantA = base.awacsPatrol ? 1 : 0;
    fighters.forEach((u, i) => {
        u.recall = i >= wantF;
    });
    awacses.forEach((u, i) => {
        u.recall = i >= wantA;
    });
    const shortFinal = based.some(
        (x) => x.hp > 0 && x.phase === "landing" && x._land === "final" && (x._alongD ?? 999) < 60,
    );
    if (base.launchT <= 0 && base.op == null && !shortFinal) {
        if (fighters.length < wantF && (base.hangar[ftype] || 0) > 0) launchOne(w, base, ftype);
        else if (awacses.length < wantA && (base.hangar.awacs || 0) > 0) launchOne(w, base, "awacs");
    }
}

// The runway/deck axis: airstrips are fixed; a carrier's deck follows its heading.
function runwayAxis(base) {
    if (base.type === "carrier") return base.face ? bearingTo(base, base.face) : (base.runwayA ?? Math.PI / 2);
    return base.runwayA ?? AIRSTRIP_RUNWAY;
}

// `homeBase` is the live home base or null, looked up once per tick by stepMovement to skip a slow
// search; if left out, it is found here.
export function flyAircraft(w, u, def, dt, homeBase) {
    // Leadership ferries + their escorts fly their own profiles, not the patrol
    // pattern — handled entirely before the airbase/runway machinery below.
    if (u.mission?.role === "leadershipFerry") return flyFerry(w, u, def, dt);
    if (u.mission?.role === "leadershipEscort") return flyEscort(w, u, def, dt);
    if (u.mission?.role === "strike") return flyStrike(w, u, def, dt);
    if (u.mission?.role === "sortieEscort") return flySortieEscort(w, u, def, dt);
    const base = homeBase !== undefined ? homeBase : (w.units.find((b) => b.id === u.baseId && b.hp > 0) ?? null);
    if (!base) {
        u.hp = 0;
        u.face = null;
        return;
    } // base lost — the wing goes down with it
    if (!u.phase) u.phase = "ground";
    if (base.op && !w.units.some((x) => x.id === base.op && x.hp > 0)) base.op = null; // free a stuck runway
    const ra = runwayAxis(base);
    const sp = def.airSpeed,
        tr = def.turnRate;
    if (u.phase !== "ground" && (u.alt || 0) > FLIGHT.TRAIL_ALT_THRESHOLD) recordTrail(u, dt);

    if (u.phase === "ground") {
        // parked on the field — stow back into stock
        const cap = hangarCapOf(base.type, u.type);
        if ((base.hangar?.[u.type] || 0) < cap) base.hangar[u.type] = (base.hangar[u.type] || 0) + 1;
        u.hp = 0;
        return;
    }
    // Helicopters don't use the runway/orbit/localizer model at all — they lift off
    // vertically, hover on a picket point, and set straight back down on the pad.
    if (def.rotary) {
        flyRotary(w, u, def, base, dt);
        return;
    }
    if (u.phase === "takeoff") {
        // roll straight down the runway, rotate, climb out
        flyClimb(u, base, ra, sp, tr, dt);
        return;
    }
    if (u.phase === "cruise") {
        // hold the patrol ring
        flyCruise(u, base, sp, tr, dt);
        return;
    }
    if (u.phase === "hold") {
        // stack on a wider ring, waiting for the runway
        flyHold(w, u, base, sp, tr, dt);
        return;
    }
    if (u.phase === "landing") {
        // intercept the localizer, final approach, touchdown, rollout
        flyLandingPhase(u, base, ra, sp, tr, dt);
        return;
    }
}
