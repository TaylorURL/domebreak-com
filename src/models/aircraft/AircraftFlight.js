// How aircraft fly their patrols: takeoff, the patrol ring, holding, landing, and helicopters. Called from
// flyAircraft in Aircraft.js, which also gets the strike, ferry and escort flights from here.
import {
    APPROACH_KM,
    CLIMB_KM,
    FLIGHT,
    HELO_CLIMB_T,
    HELO_PATROL_RATE,
    HELO_STATION_KM,
    HOLD_PAD,
    KM_PER_DEG,
    ROLL_KM,
    ROLLOUT_KM,
    UNITS,
} from "../../constants/games/GameConstants.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {cosLatSafe, unwrapLng, wrapAnglePi} from "../../utils/geo/GeoUtility.js";
import {clamp, clamp01, clampSym} from "../../utils/math/MathUtility.js";
import {advance, bearingTo, hangarCapOf, polarFrom, slew} from "./AircraftSteering.js";

export {bearingTo, hangarCapOf, polarFrom, recordTrail} from "./AircraftSteering.js";
export {flyEscort, flyFerry} from "./AircraftFerryFlight.js";
export {flySortieEscort, flyStrike} from "./AircraftStrikeFlight.js";

// Helicopters take off straight up, patrol a slow circle around the base, each from its own starting
// point, and land straight down.
export function flyRotary(w, u, def, base, dt) {
    const sp = def.airSpeed,
        tr = def.turnRate;
    const d = (a, b) => haversine(a.lng, a.lat, b.lng, b.lat);
    // Fly toward a point at up to `speed`, easing to a dead stop on arrival — the
    // per-step distance is capped at the remaining range so it never overshoots.
    const goHover = (pt, speed) => {
        const rng = d(u, pt);
        if (rng < 0.6) return true;
        advance(u, bearingTo(u, pt), Math.min(speed, rng / Math.max(dt, 1e-3)), tr, dt);
        return false;
    };
    const bearing = u.orbitA ?? 0;

    if (u.phase === "takeoff") {
        // straight up off the pad
        u.alt = slew(u.alt, 1, dt / HELO_CLIMB_T);
        u.vis = Math.min(1, (u.vis || 0) + dt / 0.6);
        u.face = polarFrom(base, 60, bearing); // nose out toward its sector
        if (u.alt > 0.25 && base.op === u.id) base.op = null; // clear of the pad
        if (u.alt >= 0.98) u.phase = "station";
        return;
    }
    if (u.phase !== "recover" && u.phase !== "landing") {
        // patrol the picket ring (default while airborne)
        u.phase = "station";
        u.alt = slew(u.alt, 1, dt);
        u.vis = 1;
        // Walk the picket point slowly around the base so the helo flies a circuit
        // rather than parking on one spot — a visible patrol, not a static hover.
        u.orbitA = (u.orbitA ?? 0) + HELO_PATROL_RATE * dt;
        const pt = polarFrom(base, HELO_STATION_KM, u.orbitA);
        goHover(pt, sp);
        u.face = polarFrom(u, 30, u.orbitA + Math.PI / 2); // nose along the patrol track
        u.fuel = (u.fuel ?? 0) - dt;
        if (u.fuel <= 0 || u.recall) u.phase = "recover";
        return;
    }
    // recover / land: fly home, then settle vertically onto the pad and stow.
    const rng = d(u, base);
    if (rng > 2.5) {
        goHover(base, sp);
        u.alt = slew(u.alt, 1, dt);
        u.vis = 1;
        if (rng < 25 && base.op == null) base.op = u.id; // reserve the pad on short approach
    } else {
        if (base.op == null) base.op = u.id;
        u.alt = slew(u.alt, 0, dt / HELO_CLIMB_T); // settle straight down
        u.face = polarFrom(base, 40, base.runwayA ?? 0);
        if (u.alt <= 0.03) {
            if (base.op === u.id) base.op = null;
            u.phase = "ground";
        }
    }
}

// Adds a moving carrier's speed to a plane's, since a carrier is nearly as fast as its planes and they
// could never catch it to orbit or land.
function baseFrameSpeed(base, sp) {
    return sp + ((base?.dest && UNITS[base.type]?.navalSpeed) || 0);
}

// Flies along the ring, banking in or out by how far off it the plane is. Used by cruise and hold.
function flyOrbitHold(base, u, sp, tr, R, dt) {
    const rd = Math.max(1, haversine(base.lng, base.lat, u.lng, u.lat));
    const desired =
        bearingTo(base, u) + Math.PI / 2 + clampSym((rd - R) / FLIGHT.ORBIT_RADIAL_DIV, FLIGHT.ORBIT_BANK_RAD);
    advance(u, desired, baseFrameSpeed(base, sp), tr, dt);
}

// Takeoff: roll down the runway and climb. Progress counts the plane's own run, not its distance from
// the base, and a moving carrier's speed is added so the plane keeps up.
export function flyClimb(u, base, ra, sp, tr, dt) {
    const baseSpd = (base.dest && UNITS[base.type]?.navalSpeed) || 0;
    const rolling = (u._to || 0) < ROLL_KM;
    const spd = rolling ? baseSpd + sp * FLIGHT.ROLL_SPEED_MULT : sp;
    u._to = (u._to || 0) + spd * dt;
    u.alt = u._to < ROLL_KM ? 0 : Math.min(1, (u._to - ROLL_KM) / CLIMB_KM);
    u.vis = Math.min(1, u._to / FLIGHT.TAKEOFF_VIS_KM);
    advance(u, ra, spd, tr, dt);
    if ((u._to || 0) > ROLL_KM + FLIGHT.ROLL_CLEAR_PAD_KM && base.op === u.id) base.op = null; // wheels up — runway clear for the next mover
    if (u.alt >= 1) {
        u.phase = "cruise";
        if (base.op === u.id) base.op = null;
        u._to = 0;
    }
}

// Cruise: hold the patrol ring.
export function flyCruise(u, base, sp, tr, dt) {
    u.alt = slew(u.alt, 1, dt / FLIGHT.CRUISE_ALT_SLEW_T);
    u.vis = 1;
    flyOrbitHold(base, u, sp, tr, u.orbitR, dt);
    u.fuel = (u.fuel ?? 0) - dt;
    if (u.fuel <= 0 || u.recall) u.phase = "hold"; // bingo fuel / recalled → recover
}

// Hold: circle wider while waiting for the runway. The runway is claimed only on short final, so
// takeoffs continue between landings.
export function flyHold(w, u, base, sp, tr, dt) {
    u.alt = slew(u.alt, 1, dt / FLIGHT.CRUISE_ALT_SLEW_T);
    u.vis = 1;
    flyOrbitHold(base, u, sp, tr, u.orbitR + HOLD_PAD, dt);
    const inPattern = w.units.filter((x) => x.baseId === base.id && x.hp > 0 && x.phase === "landing").length;
    if (inPattern < FLIGHT.HOLD_PATTERN_MAX) {
        u.phase = "landing";
        u._land = "toFinal";
    }
}

// Approach ("toFinal"): fly the runway heading with a correction of up to about 63° toward the
// centerline. Too close or on the wrong side, fly outward first, then turn in.
function flyApproachIntercept(u, base, ra, sp, tr, dt) {
    u.alt = 1;
    u.vis = 1;
    const cosLat = cosLatSafe(base.lat);
    const dLng = unwrapLng(u.lng - base.lng, 0);
    const px = dLng * cosLat * KM_PER_DEG,
        py = (u.lat - base.lat) * KM_PER_DEG;
    const axx = Math.cos(ra),
        axy = Math.sin(ra);
    const along = -(px * axx + py * axy); // km out on the APPROACH side of the threshold
    const cross = -px * axy + py * axx; // signed cross-track distance from the centerline
    const LEAD = clamp((sp / tr) * FLIGHT.LEAD_SPEED_TURN_MULT, FLIGHT.LEAD_MIN_KM, FLIGHT.LEAD_MAX_KM);
    const fsp = baseFrameSpeed(base, sp);
    if (along > FLIGHT.INTERCEPT_ALONG_KM) {
        const desired = ra + clampSym(-cross / FLIGHT.INTERCEPT_CROSS_DIV, FLIGHT.INTERCEPT_TURN_RAD);
        advance(u, desired, fsp, tr, dt);
        const dh = wrapAnglePi(ra - (u.hdg ?? ra));
        const capture = crossGate(sp, tr, FLIGHT.INTERCEPT_CAPTURE_CROSS_KM, FLIGHT.INTERCEPT_CAPTURE_RADIUS_FRAC);
        if (Math.abs(cross) < capture && Math.abs(dh) < FLIGHT.INTERCEPT_CAPTURE_HDG_RAD) u._land = "final";
    } else {
        // Outbound to pattern entry: offset to the jet's own side so the
        // turn back in is a single smooth procedure turn.
        const side = cross >= 0 ? 1 : -1;
        const back = polarFrom(base, LEAD * FLIGHT.PATTERN_ENTRY_BACK_MULT, ra + Math.PI);
        const entry = polarFrom(back, FLIGHT.PATTERN_ENTRY_OFFSET_KM * side, ra + Math.PI / 2);
        advance(u, bearingTo(u, entry), fsp, tr, dt);
    }
}

// How far off the centerline this plane may be, from its turning circle (sp/tr), so slow planes like
// AWACS and bombers can still land; FLIGHT sets the minimum.
function crossGate(sp, tr, floorKm, frac) {
    return Math.max(floorKm, (sp / Math.max(tr, 1e-3)) * frac);
}

// Final approach: like "toFinal" but tighter and slower, descending along the glide slope.
function flyApproachFinal(u, base, ra, sp, tr, dt) {
    const cosLat = cosLatSafe(base.lat);
    const dLng = unwrapLng(u.lng - base.lng, 0);
    const px = dLng * cosLat * KM_PER_DEG,
        py = (u.lat - base.lat) * KM_PER_DEG;
    const axx = Math.cos(ra),
        axy = Math.sin(ra);
    const along = -(px * axx + py * axy);
    const cross = -px * axy + py * axx;
    u._alongD = along;
    const gate = crossGate(sp, tr, FLIGHT.CROSS_CAPTURE_KM, FLIGHT.CAPTURE_TURN_RADIUS_FRAC);
    // Blown approach (short and still off the centerline) → go around.
    if (along < FLIGHT.GO_AROUND_ALONG_KM && Math.abs(cross) > gate) {
        u._land = null;
        u._alongD = null;
        u.phase = "hold";
        return;
    }
    // Short final: claim the strip. Occupied by someone else → go around.
    if (along < FLIGHT.SHORT_FINAL_ALONG_KM) {
        if (base.op == null) base.op = u.id;
        else if (base.op !== u.id) {
            u._land = null;
            u._alongD = null;
            u.phase = "hold";
            return;
        }
    }
    const desired = ra + clampSym(-cross / FLIGHT.FINAL_CROSS_DIV, FLIGHT.FINAL_TURN_RAD);
    advance(u, desired, baseFrameSpeed(base, sp * FLIGHT.FINAL_SPEED_MULT), tr, dt);
    u.alt = slew(u.alt, clamp01(along / (APPROACH_KM * FLIGHT.GLIDE_SLOPE_FRAC)), dt / FLIGHT.FINAL_ALT_SLEW_T);
    u.vis = 1;
    if (
        along <= baseFrameSpeed(base, sp * FLIGHT.FINAL_SPEED_MULT) * dt + FLIGHT.TOUCHDOWN_ARRIVE_PAD_KM &&
        Math.abs(cross) < gate
    ) {
        u._land = "rollout";
        u._roll = 0;
        u.alt = Math.min(u.alt, FLIGHT.TOUCHDOWN_ALT_CAP);
    }
}

// Land: touchdown — roll out and decelerate.
function flyLandRollout(u, base, ra, sp, tr, dt) {
    const decel = Math.max(FLIGHT.ROLLOUT_MIN_DECEL, 1 - (u._roll || 0) / ROLLOUT_KM);
    advance(u, ra, sp * FLIGHT.ROLLOUT_SPEED_MULT * decel, tr, dt);
    u._roll = (u._roll || 0) + sp * FLIGHT.ROLLOUT_SPEED_MULT * decel * dt;
    u.alt = 0;
    u.vis = Math.max(0, 1 - (u._roll || 0) / (ROLLOUT_KM * FLIGHT.ROLLOUT_VIS_FRAC));
    if ((u._roll || 0) >= ROLLOUT_KM) {
        // Taxi in — the airframe returns to hangar stock (stock rotation
        // relaunches a fresh one if the patrol still wants it up).
        const cap = hangarCapOf(base.type, u.type);
        if ((base.hangar?.[u.type] || 0) < cap) base.hangar[u.type] = (base.hangar[u.type] || 0) + 1;
        if (base.op === u.id) base.op = null;
        u.hp = 0;
    }
}

// Landing dispatcher: intercept the localizer, final approach, touchdown, rollout.
export function flyLandingPhase(u, base, ra, sp, tr, dt) {
    if (u._land === "toFinal") flyApproachIntercept(u, base, ra, sp, tr, dt);
    else if (u._land === "final") flyApproachFinal(u, base, ra, sp, tr, dt);
    else flyLandRollout(u, base, ra, sp, tr, dt);
}
