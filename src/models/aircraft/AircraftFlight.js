// How aircraft fly each phase (takeoff, patrol, landing, ferry and escort runs, helicopters), called from
// flyAircraft and flyFerry in Aircraft.js.
import {
    APPROACH_KM,
    CLIMB_KM,
    FLIGHT,
    HANGAR_SPEC,
    HELO_CLIMB_T,
    HELO_PATROL_RATE,
    HELO_STATION_KM,
    HOLD_PAD,
    KM_PER_DEG,
    LEADERSHIP,
    ROLL_KM,
    ROLLOUT_KM,
    STRIKE,
    TRAIL_DT,
    TRAIL_LEN,
    UNITS,
} from "../../constants/games/GameConstants.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {cosLatSafe, offsetKmPolar, unwrapLng, wrapAnglePi} from "../../utils/geo/GeoUtility.js";
import {clamp, clamp01, clampSym} from "../../utils/math/MathUtility.js";
import {nationOf} from "../worlds/WorldState.js";
import {findTarget, idMapOf, nearestEnemyTarget} from "../combat/Combat.js";
import {atWar} from "../worlds/WorldQueries.js";

// The point radiusKm from o at angle ang (east = 0, counterclockwise), the same angles bearingTo() uses.
export const polarFrom = offsetKmPolar;

// The heading from `from` to `to` along the shortest path on the globe, in polarFrom's angles. A flat
// bearing would send far-north flights the long way around instead of over the pole.
export function bearingTo(from, to) {
    const rad = Math.PI / 180;
    const la1 = from.lat * rad,
        la2 = to.lat * rad,
        dLng = (to.lng - from.lng) * rad;
    const y = Math.sin(dLng) * Math.cos(la2);
    const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLng);
    return Math.PI / 2 - Math.atan2(y, x); // compass (0 = N, clockwise) -> math angle (0 = E, ccw)
}

// Rotate `cur` toward `target` by at most `maxDelta`, shortest way around.
function turnToward(cur, target, maxDelta) {
    const d = wrapAnglePi(target - cur);
    return Math.abs(d) <= maxDelta ? target : cur + Math.sign(d) * maxDelta;
}

// Turns toward `desired` no faster than turnRate, then moves one step the way the plane is pointing.
function advance(u, desired, speedKm, turnRate, dt) {
    u.hdg = turnToward(u.hdg == null ? desired : u.hdg, desired, turnRate * dt);
    const p = polarFrom(u, speedKm * dt, u.hdg);
    let lat = p.lat,
        lng = p.lng;
    // Flying over a pole pushes latitude past 90, so fold it back across the pole and flip the
    // heading; a bad latitude also crashes map.project().
    if (lat > 90) {
        lat = 180 - lat;
        lng += 180;
        u.hdg = -u.hdg;
    } else if (lat < -90) {
        lat = -180 - lat;
        lng += 180;
        u.hdg = -u.hdg;
    }
    u.lng = unwrapLng(lng, 0); // keep coordinates sane across the antimeridian
    u.lat = lat;
    u.face = polarFrom(u, Math.max(18, speedKm), u.hdg);
}

export function hangarCapOf(baseType, acType) {
    return HANGAR_SPEC[baseType]?.[acType] || 0;
}

// Rate-limited approach toward a target — kills every altitude pop (go-arounds,
// capture handoffs) by slewing instead of snapping.
function slew(cur, tgt, maxDelta) {
    const base = cur ?? tgt;
    return base + clampSym(tgt - base, maxDelta);
}

export function recordTrail(u, dt) {
    u._trailT = (u._trailT || 0) + dt;
    if (u._trailT < TRAIL_DT) return;
    u._trailT = 0;
    (u.trail ||= []).push([u.lng, u.lat, u.alt || 0]);
    if (u.trail.length > TRAIL_LEN) u.trail.shift();
}

// Flies beside the leader transport until its run ends, then returns to the hangar. Combat skips these
// escorts, so they never break off to shoot.
export function flyEscort(w, u, def, dt) {
    const m = u.mission;
    const sp = def.airSpeed,
        tr = def.turnRate;
    const dist = (a, b) => haversine(a.lng, a.lat, b.lng, b.lat);
    u.vis = Math.min(1, (u.vis || 0) + dt / 0.8);
    if ((u.alt || 0) > 0.02) recordTrail(u, dt);
    // Id lookups via the amortized id map — these run once per flight sub-step
    // (up to ~12 per aircraft per tick), where a linear scan multiplied badly.
    const units = idMapOf(w.units);
    const leadRef = units.get(m.leadId);
    const lead = leadRef && leadRef.hp > 0 && leadRef.mission?.role === "leadershipFerry" ? leadRef : null;
    const homeRef = units.get(m.homeId);
    const home = homeRef && homeRef.hp > 0 ? homeRef : null;
    if (lead) {
        // Fan the escorts around the ferry by index so a flight spreads out, and
        // match the ferry's altitude so they climb/descend with it on the pads.
        const escorts = Math.max(1, LEADERSHIP.escortsPerFerry);
        const ang = ((m.idx || 0) / escorts) * 2 * Math.PI + Math.PI / 2;
        const fp = polarFrom(lead, LEADERSHIP.escortOffsetKm, ang);
        u.alt = Math.max(0.35, lead.alt || 0);
        const rng = dist(u, fp);
        const speed = clamp(rng * 1.4, sp * 0.35, sp);
        advance(u, bearingTo(u, fp), speed, tr * 2, dt);
        return;
    }
    // Run over (ferry stowed or shot down): recover to the home strip and stow.
    if (!home) {
        u.hp = 0;
        u.face = null;
        return;
    }
    u.alt = 1;
    if (dist(u, home) <= LEADERSHIP.arriveKm) {
        const cap = hangarCapOf(home.type, u.type);
        if ((home.hangar?.[u.type] || 0) < cap) home.hangar[u.type] = (home.hangar[u.type] || 0) + 1;
        u.hp = 0; // stow into fighter stock
        return;
    }
    advance(u, bearingTo(u, home), sp, tr, dt);
}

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

// toPickup: nothing to lift here → skip ahead; otherwise fly to the pickup
// point and, on arrival, start the timed load.
function ferryToPickup(u, m, pickup, sourceEmpty, flyTo) {
    if (sourceEmpty || !pickup) {
        m.phase = m.cargo > 0 ? "toDrop" : "toHome";
        return;
    }
    if (flyTo(pickup)) {
        m.phase = "loading";
        m.timer = LEADERSHIP.loadSec;
        u.alt = 0;
    }
}

// loading: sit on the pad for the timed load, then take on as much cargo as
// there's room for and source has, before moving on.
function ferryLoading(u, m, dt, release, n, city) {
    u.alt = 0;
    m.timer -= dt;
    if (m.timer <= 0) {
        const room = LEADERSHIP.perPlane - m.cargo;
        if (release) {
            const take = n?.lead ? Math.min(room, n.lead.sheltered || 0) : 0;
            if (take > 0) {
                n.lead.sheltered -= take;
                m.cargo += take;
            }
        } else {
            const take = city && city.alive ? Math.min(room, city.leaders || 0) : 0;
            if (take > 0) {
                city.leaders -= take;
                m.cargo += take;
            }
        }
        m.phase = m.cargo > 0 ? "toDrop" : "toHome";
    }
}

// toDrop: destination lost → carry home and redeposit safely; otherwise fly to
// the drop point and, on arrival, start the timed unload.
function ferryToDrop(u, m, drop, dropGone, flyTo) {
    if (dropGone || !drop) {
        m.phase = "toHome";
        return;
    }
    if (flyTo(drop)) {
        m.phase = "unloading";
        m.timer = LEADERSHIP.unloadSec;
        u.alt = 0;
    }
}

// unloading: sit on the pad for the timed unload, deliver any cargo (or
// redeposit it safely if the destination went bad mid-run), then head home.
function ferryUnloading(u, m, dt, release, city, n, redeposit) {
    u.alt = 0;
    m.timer -= dt;
    if (m.timer <= 0) {
        if (m.cargo > 0) {
            if (release) {
                if (city && city.alive) city.leaders = (city.leaders || 0) + m.cargo;
                else redeposit();
            } else if (n?.lead) n.lead.sheltered += m.cargo;
            m.cargo = 0;
        }
        m.phase = "toHome";
    }
}

// toHome (also the default): fly home, drop off leftover cargo, and return to the hangar. With no home
// strip, the plane and cargo are lost.
function ferryToHome(u, home, redeposit, flyTo) {
    if (!home) {
        redeposit();
        u.hp = 0;
        u.face = null;
        return;
    }
    if (flyTo(home)) {
        redeposit(); // only carries cargo here if it was diverted; a normal run lands empty
        const cap = hangarCapOf(home.type, "transport");
        if ((home.hangar?.transport || 0) < cap) home.hangar.transport = (home.hangar.transport || 0) + 1;
        u.hp = 0; // stow into stock; evacTick relaunches if there is more to move
    }
}

// Carries leaders from a city to the bunker ("shelter") or back ("release"), landing to load and unload.
// Cargo that can't be delivered is put somewhere safe, or lost if nowhere is.
export function flyFerry(w, u, def, dt) {
    const m = u.mission;
    const release = m.mode === "release";
    const sp = def.airSpeed,
        tr = def.turnRate;
    const dist = (a, b) => haversine(a.lng, a.lat, b.lng, b.lat);
    const n = nationOf(w, u.slot);
    // Id lookups via the amortized id map — one per waypoint per sub-step.
    const units = idMapOf(w.units);
    const city = idMapOf(w.cities).get(m.capId);
    const bunkerRef = units.get(m.bunkerId);
    const bunker = bunkerRef && bunkerRef.hp > 0 ? bunkerRef : null;
    const homeRef = units.get(m.homeId);
    const home = homeRef && homeRef.hp > 0 ? homeRef : null;
    const pickup = release ? bunker : city; // where cargo is loaded
    const drop = release ? city : bunker; // where cargo is delivered
    u.vis = Math.min(1, (u.vis || 0) + dt / FLIGHT.FERRY_VIS_RAMP_T);
    if ((u.alt || 0) > FLIGHT.TRAIL_ALT_THRESHOLD) recordTrail(u, dt);
    // Stuck cargo goes back to the city on shelter runs, or stays in the bunker (else a living city)
    // on release runs; with nowhere left, it is lost.
    const redeposit = () => {
        if (!(m.cargo > 0)) return;
        if (release) {
            if (bunker && n?.lead) n.lead.sheltered += m.cargo;
            else {
                const alt = w.cities.find((c) => c.slot === u.slot && c.alive);
                if (alt) alt.leaders = (alt.leaders || 0) + m.cargo;
                else if (n?.lead) n.lead.lost += m.cargo;
            }
        } else if (city && city.alive) city.leaders = (city.leaders || 0) + m.cargo;
        else if (n?.lead) n.lead.lost += m.cargo;
        m.cargo = 0;
    };
    const flyTo = (pt) => {
        const rng = dist(u, pt);
        if (rng <= LEADERSHIP.arriveKm) {
            u.lng = pt.lng; // snap onto the pad so the ground-hold reads as a clean landing
            u.lat = pt.lat;
            return true;
        }
        u.alt = 1;
        // Slow down and turn tighter near a waypoint; the stops are closer than a transport's normal
        // turning circle.
        const speed = clamp(rng / FLIGHT.FERRY_APPROACH_RANGE_DIV, sp * FLIGHT.FERRY_APPROACH_SPEED_MULT, sp);
        advance(u, bearingTo(u, pt), speed, tr * FLIGHT.FERRY_APPROACH_TURN_MULT, dt);
        return false;
    };
    // Is there anything left to load at the source?
    const sourceEmpty = release
        ? !bunker || (n?.lead?.sheltered || 0) <= 0
        : !city || !city.alive || (city.leaders || 0) <= 0;
    // Is the delivery destination still valid?
    const dropGone = release ? !city || !city.alive : !bunker;
    switch (m.phase) {
        case "toPickup":
            ferryToPickup(u, m, pickup, sourceEmpty, flyTo);
            break;
        case "loading":
            ferryLoading(u, m, dt, release, n, city);
            break;
        case "toDrop":
            ferryToDrop(u, m, drop, dropGone, flyTo);
            break;
        case "unloading":
            ferryUnloading(u, m, dt, release, city, n, redeposit);
            break;
        case "toHome":
        default:
            ferryToHome(u, home, redeposit, flyTo);
            break;
    }
}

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
