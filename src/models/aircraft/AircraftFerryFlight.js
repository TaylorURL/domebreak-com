// Leader transport flights between cities and the bunker, and the fighters escorting them.
import {FLIGHT, LEADERSHIP} from "../../constants/games/GameConstants.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {nationOf} from "../worlds/WorldState.js";
import {idMapOf} from "../combat/Combat.js";
import {advance, bearingTo, hangarCapOf, polarFrom, recordTrail} from "./AircraftSteering.js";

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
