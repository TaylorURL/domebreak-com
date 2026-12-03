// Land belongs to the nearest living city (see inTerritory in WorldQueries.js), so changing
// a city's slot also hands over the land around it.
import {haversine, withinKm} from "../../utils/geo/GeodesicUtility.js";
import {CAPTURE, NEUTRAL, UNITS} from "../../constants/games/GameConstants.js";
import {nationOf, nextId} from "../worlds/WorldState.js";
import {atWar, bordersTerritory, neutralSlotSet} from "../worlds/WorldQueries.js";
import {captureCityLeaders, decapitateNation} from "../leadership/Leadership.js";

// A unit that can plant the flag: a living capture-flagged ground unit (infantry
// or tank per its UNITS entry).
function isCaptor(u) {
    return u.hp > 0 && UNITS[u.type]?.capture;
}

// The nearest unit at war with `slot` inside the hold radius owns the capture attempt.
function nearestCaptor(w, captors, slot, lng, lat) {
    let captor = null,
        best = Infinity;
    for (const u of captors) {
        if (u.hp <= 0 || u.slot === slot || !atWar(w, u.slot, slot)) continue;
        if (!withinKm(u.lng, u.lat, lng, lat, CAPTURE.holdKm)) continue;
        const d = haversine(u.lng, u.lat, lng, lat);
        if (d < best) {
            best = d;
            captor = u;
        }
    }
    return captor;
}

// An enemy unit inside the contest radius pauses the capture.
function contestedAt(w, captorSlot, lng, lat, selfId) {
    for (const u of w.units) {
        if (u.hp <= 0 || u.id === selfId || !atWar(w, captorSlot, u.slot)) continue;
        if (withinKm(u.lng, u.lat, lng, lat, CAPTURE.contestKm)) return true;
    }
    return false;
}

// The same province key the map colors by, so the game and map always agree on owners.
// The "s:" prefix keeps a state name from matching a real province id.
const provinceKey = (c) => c.region || "s:" + (c.state || "");

// Taking a city takes its whole province. The cities keep their health and population
// and start earning for the new owner at once.
function flipState(w, city, toSlot) {
    const fromSlot = city.slot,
        key = provinceKey(city);
    for (const c of w.cities) {
        if (c.alive && c.slot === fromSlot && provinceKey(c) === key) {
            // Leaders in the city are killed, and must be counted before the slot changes
            // so the loss goes to the old owner.
            captureCityLeaders(w, c);
            c.slot = toSlot;
            c.capture = null;
        }
    }
}

// Enemy cities are captured in war; neutral cities next to a fighting nation are annexed
// without one. Both work the same way and end with a `captured` event.
export function captureTick(w, dt) {
    if (dt <= 0) return;
    // Gathered once so each city checks only these few units, not every unit in the world,
    // which was slow every tick.
    const captors = w.units.filter(isCaptor);
    const neutral = neutralSlotSet(w);
    for (const c of w.cities) {
        if (!c.alive) {
            c.capture = null;
            continue;
        }
        if (neutral.has(c.slot)) annexCity(w, c, dt, captors);
        else captureCity(w, c, dt, captors);
    }
    captureBunkers(w, dt, captors);
}

// Progress grows while an enemy unit holds the city unopposed, faster if it is attacking it.
// Otherwise progress drains away.
function captureCity(w, c, dt, captors) {
    // The nearest unit at war with the owner, inside the hold radius.
    const captor = captors.length ? nearestCaptor(w, captors, c.slot, c.lng, c.lat) : null;
    // Decay + drop the tracker when nobody is holding this city.
    if (!captor) {
        if (c.capture) {
            c.capture.progress -= CAPTURE.decayPerSec * dt;
            if (c.capture.progress <= 0) c.capture = null;
        }
        return;
    }
    // A unit from a different nation starts the progress over.
    if (!c.capture || c.capture.slot !== captor.slot) c.capture = {slot: captor.slot, progress: 0};
    // Any enemy of the captor within contestKm stops and drains progress.
    if (contestedAt(w, captor.slot, c.lng, c.lat, null)) {
        c.capture.progress = Math.max(0, c.capture.progress - CAPTURE.decayPerSec * dt);
        return;
    }
    // A captor with an attack order on this city captures it faster.
    const assault = captor.targetId === c.id ? CAPTURE.assaultMult || 1 : 1;
    c.capture.assault = assault > 1; // surfaced in the capture HUD
    c.capture.progress += (dt / CAPTURE.captureSec) * assault;
    if (c.capture.progress >= 1) flipCaptured(w, c, captor.slot, {});
}

// Like captureCity without a war, but only for neutral land that borders the nation.
// A rival nation's unit within contestKm pauses the claim.
function annexCity(w, c, dt, captors) {
    const captor = captors.length ? nearestAnnexer(w, captors, c) : null;
    if (!captor) {
        if (c.capture) {
            c.capture.progress -= CAPTURE.decayPerSec * dt;
            if (c.capture.progress <= 0) c.capture = null;
        }
        return;
    }
    if (!c.capture || c.capture.slot !== captor.slot) c.capture = {slot: captor.slot, progress: 0, annex: true};
    if (annexContestedAt(w, captor.slot, c.lng, c.lat)) {
        c.capture.progress = Math.max(0, c.capture.progress - CAPTURE.decayPerSec * dt);
        return;
    }
    c.capture.progress += dt / NEUTRAL.annexSec;
    if (c.capture.progress >= 1) flipCaptured(w, c, captor.slot, {annex: 1});
}

// `extra` marks the event as an annexation or capture so the news ticker words it right.
function flipCaptured(w, c, toSlot, extra) {
    w.events.push({
        id: nextId(w, "e"),
        t: w.time,
        type: "captured",
        cityId: c.id,
        state: c.state || "",
        lng: c.lng,
        lat: c.lat,
        slot: toSlot,
        fromSlot: c.slot,
        ...extra,
    });
    flipState(w, c, toSlot); // clears c.capture (and the rest of the state's)
}

// The nearest capture-flagged unit of an ACTIVE nation holding neutral city c that
// is eligible to annex it (its nation borders the city). Null when none qualifies.
function nearestAnnexer(w, captors, c) {
    let captor = null,
        best = Infinity;
    for (const u of captors) {
        if (u.hp <= 0 || u.slot === c.slot) continue;
        const n = nationOf(w, u.slot);
        if (!n || n.active === false) continue; // only active nations annex
        if (!withinKm(u.lng, u.lat, c.lng, c.lat, CAPTURE.holdKm)) continue;
        if (!bordersTerritory(w, u.slot, c.lng, c.lat, NEUTRAL.annexBorderKm)) continue;
        const d = haversine(u.lng, u.lat, c.lng, c.lat);
        if (d < best) {
            best = d;
            captor = u;
        }
    }
    return captor;
}

// A rival active nation's captor contesting the same neutral city within contestKm.
function annexContestedAt(w, slot, lng, lat) {
    for (const u of w.units) {
        if (u.hp <= 0 || u.slot === slot || !isCaptor(u)) continue;
        const n = nationOf(w, u.slot);
        if (!n || n.active === false) continue;
        if (withinKm(u.lng, u.lat, lng, lat, CAPTURE.contestKm)) return true;
    }
    return false;
}

// Enemy infantry holding the bunker long enough kills every leader of its owner, who then
// loses (decapitationTick in WarResolution.js). Same rules as capturing a city.
function captureBunkers(w, dt, captors) {
    for (const b of w.units) {
        if (b.type !== "bunker" || b.hp <= 0) continue;
        const captor = captors.length ? nearestCaptor(w, captors, b.slot, b.lng, b.lat) : null;
        if (!captor) {
            if (b.capture) {
                b.capture.progress -= CAPTURE.decayPerSec * dt;
                if (b.capture.progress <= 0) b.capture = null;
            }
            continue;
        }
        if (!b.capture || b.capture.slot !== captor.slot) b.capture = {slot: captor.slot, progress: 0};
        // The bunker itself doesn't count as a defender.
        if (contestedAt(w, captor.slot, b.lng, b.lat, b.id)) {
            b.capture.progress = Math.max(0, b.capture.progress - CAPTURE.decayPerSec * dt);
            continue;
        }
        const assault = captor.targetId === b.id ? CAPTURE.assaultMult || 1 : 1;
        b.capture.assault = assault > 1;
        b.capture.progress += (dt / CAPTURE.captureSec) * assault;
        if (b.capture.progress >= 1) {
            const fromSlot = b.slot;
            w.events.push({
                id: nextId(w, "e"),
                t: w.time,
                type: "captured",
                kind: "bunker",
                unitId: b.id,
                bunker: 1,
                lng: b.lng,
                lat: b.lat,
                slot: captor.slot,
                fromSlot,
            });
            decapitateNation(w, fromSlot); // seizing command ends the nation
            b.capture = null;
            b.hp = 0; // the bunker itself falls with its command
        }
    }
}
