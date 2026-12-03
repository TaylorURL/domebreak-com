// Leaders are whole-number tokens placed in a nation's top cities and flown to the bunker in war.
// Losses are read from the city.alive and unit.hp flags that combat already sets.
import {LEADERSHIP} from "../../constants/games/GameConstants.js";
import {nationOf, nextId} from "../worlds/WorldState.js";
import {atWar} from "../worlds/WorldQueries.js";
import {ensureHangar, launchEscort, launchFerry} from "../aircraft/Aircraft.js";
import {clamp} from "../../utils/math/MathUtility.js";

// An airstrip launches at most one ferry, with its fighter escort, every LEADERSHIP.launchGapSec.
function dispatchFerry(w, strip, capId, bunkerId, mode) {
    if (w.time - (strip._ferryAt ?? -Infinity) < LEADERSHIP.launchGapSec) return null;
    const ferry = launchFerry(w, strip, capId, bunkerId, mode);
    if (!ferry) return null;
    strip._ferryAt = w.time;
    for (let i = 0; i < LEADERSHIP.escortsPerFerry; i++) launchEscort(w, strip, ferry.id, i);
    return ferry;
}

// Capital first, then biggest population first.
function cityPriority(a, b) {
    const ca = a.cap ? 1 : 0,
        cb = b.cap ? 1 : 0;
    if (ca !== cb) return cb - ca;
    return (b.pop || 0) - (a.pop || 0);
}

// The capital gets LEADERSHIP.capitalShare; the rest is split by population across the next
// largest cities, rounded so the tokens always add up to startTokens.
export function distributeLeadership(nations, cities) {
    for (const n of nations)
        seedLeadership(
            n,
            cities.filter((c) => c.slot === n.slot),
        );
}

function seedLeadership(n, ownCities) {
    n.lead = {total: LEADERSHIP.startTokens, lost: 0, sheltered: 0};
    n.commandMult = 1;
    n._evac = false;
    const own = ownCities.filter((c) => c.alive !== false);
    for (const c of own) c.leaders = 0;
    if (!own.length) {
        n.lead.total = 0; // nation with no cities — nothing to seed (buildSetup shouldn't produce this)
        return;
    }
    const ordered = [...own].sort(cityPriority);
    const selected = ordered.slice(0, Math.max(1, LEADERSHIP.leaderCities));
    const total = LEADERSHIP.startTokens;
    if (selected.length === 1) {
        selected[0].leaders = total;
        return;
    }
    // Capital keeps the biggest slice, but never so much that the other selected
    // cities can't each hold at least one leader.
    const capTokens = clamp(Math.round(total * LEADERSHIP.capitalShare), 1, total - (selected.length - 1));
    const others = selected.slice(1);
    const rest = total - capTokens;
    const wsum = others.reduce((s, c) => s + (c.pop || 1), 0) || 1;
    const alloc = others.map((c) => {
        const exact = (rest * (c.pop || 1)) / wsum;
        return {c, base: Math.floor(exact), frac: exact - Math.floor(exact)};
    });
    let leftover = rest - alloc.reduce((s, a) => s + a.base, 0);
    alloc.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < alloc.length && leftover > 0; i++, leftover--) alloc[i].base++;
    selected[0].leaders = capTokens;
    for (const a of alloc) a.c.leaders = a.base;
}

// Leadership as a 0..100 percentage (surviving tokens over the starting pool).
export function leadershipPct(n) {
    if (!n?.lead || !n.lead.total) return 100;
    return Math.round(((n.lead.total - n.lead.lost) / n.lead.total) * 100);
}

// National output multiplier from Leadership: commandFloor at 0%, 1.0 at 100%.
function commandFactor(n) {
    if (!n?.lead || !n.lead.total) return 1;
    const f = Math.max(0, (n.lead.total - n.lead.lost) / n.lead.total);
    return LEADERSHIP.commandFloor + (1 - LEADERSHIP.commandFloor) * f;
}

// The nation's living Leadership Bunker (maxCount 1), or null.
function bunkerOf(w, slot) {
    return w.units.find((u) => u.slot === slot && u.type === "bunker" && u.hp > 0) || null;
}

function airstripsOf(w, slot) {
    return w.units.filter((u) => u.slot === slot && u.type === "airstrip" && u.hp > 0);
}

// Living cities of a nation that still hold leaders, in evacuation priority order
// (capital first, then by population).
function citiesWithLeaders(w, slot) {
    return w.cities.filter((c) => c.slot === slot && c.alive && (c.leaders || 0) > 0).sort(cityPriority);
}

// Read-only summary for the HUD. Null for old saves with no leaders.
export function leadershipStatus(w, slot) {
    const n = nationOf(w, slot);
    if (!n || !n.lead) return null;
    let atCity = 0;
    for (const c of w.cities) if (c.slot === slot && c.alive) atCity += c.leaders || 0;
    let inTransit = 0;
    for (const u of w.units) {
        if (u.slot === slot && u.hp > 0 && u.mission?.role === "leadershipFerry") inTransit += u.mission.cargo || 0;
    }
    const atWarNow = w.nations.some((m) => m.alive && atWar(w, slot, m.slot));
    return {
        pct: leadershipPct(n),
        total: n.lead.total || 0,
        lost: n.lead.lost || 0,
        sheltered: n.lead.sheltered || 0,
        atCity,
        inTransit,
        exposed: atCity > 0,
        evac: !!n._evac,
        mode: n._evac || null, // "shelter" | "release" | null
        atWar: atWarNow,
        hasBunker: !!bunkerOf(w, slot),
        hasAirstrip: airstripsOf(w, slot).length > 0,
        sites: citiesWithLeaders(w, slot).map((c) => c.name),
        // Per-location leader counts for the HUD breakdown — where each token sits.
        atCities: citiesWithLeaders(w, slot).map((c) => ({name: c.name, cap: !!c.cap, n: c.leaders || 0})),
    };
}

// Turns on sheltering; evacTick sends the planes.
export function shelterLeadership(w, slot) {
    const n = nationOf(w, slot);
    if (!n || !n.lead) return {error: "No leadership to shelter."};
    if (!bunkerOf(w, slot)) return {error: "Build a Leadership Bunker first."};
    if (!airstripsOf(w, slot).length) return {error: "Build an Airstrip first."};
    n._evac = "shelter";
    return {ok: true};
}

// Flies sheltered leaders from the bunker back to the cities.
export function releaseLeadership(w, slot) {
    const n = nationOf(w, slot);
    if (!n || !n.lead) return {error: "No leadership to release."};
    if (!bunkerOf(w, slot)) return {error: "No Leadership Bunker."};
    if ((n.lead.sheltered || 0) <= 0) return {error: "No leadership is sheltered."};
    if (!airstripsOf(w, slot).length) return {error: "Build an Airstrip first."};
    n._evac = "release";
    return {ok: true};
}

// Stored once per tick so the income formula can read a plain number.
export function updateCommand(w) {
    for (const n of w.nations) if (n.alive) n.commandMult = commandFactor(n);
}

// Each airstrip sends ferries to the top city whose leaders no ferry is already fetching,
// so planes spread across cities. Evac ends when the cities are empty and no ferry is flying.
export function evacTick(w) {
    for (const n of w.nations) {
        if (!n.alive || !n.lead) continue;
        // Neutrals never shelter, and they are about 95% of nations.
        if (n.active === false) continue;
        // An AI shelters its leaders in war and brings them home in peace, avoiding both
        // stability penalties. The player does this by hand.
        if (n.isAi) {
            // Reads its own relations instead of calling atWar() on every nation, which was slow.
            let atWarNow = false;
            for (const s in n.relations) {
                if (n.relations[s] === "war" && nationOf(w, +s)?.alive) {
                    atWarNow = true;
                    break;
                }
            }
            if (atWarNow) {
                if (n._evac !== "shelter" && citiesWithLeaders(w, n.slot).length) n._evac = "shelter";
            } else if (n._evac !== "release" && (n.lead.sheltered || 0) > 0) {
                n._evac = "release";
            }
        }
        if (!n._evac) continue;
        const bunker = bunkerOf(w, n.slot);
        if (!bunker) {
            if (n._evac === "release") n._evac = false; // nothing to release from
            continue;
        }
        const strips = airstripsOf(w, n.slot);
        if (!strips.length) continue;
        for (const s of strips) ensureHangar(w, s);
        const ferries = w.units.filter((u) => u.slot === n.slot && u.hp > 0 && u.mission?.role === "leadershipFerry");
        const perStrip = new Map();
        for (const u of ferries) perStrip.set(u.mission.homeId, (perStrip.get(u.mission.homeId) || 0) + 1);
        if (n._evac === "release") {
            releaseAssign(w, n, bunker, strips, ferries, perStrip);
            continue;
        }
        const sites = citiesWithLeaders(w, n.slot);
        if (!sites.length) {
            if (!ferries.length) n._evac = false; // evacuation complete
            continue;
        }
        // A loading ferry hasn't taken leaders out of city.leaders yet, so it counts here.
        // Otherwise a second ferry is sent for the same leaders and finds the city empty.
        const inbound = new Map();
        for (const u of ferries) {
            if (u.mission.phase === "toPickup" || u.mission.phase === "loading") {
                inbound.set(u.mission.capId, (inbound.get(u.mission.capId) || 0) + LEADERSHIP.perPlane);
            }
        }
        const needsFerry = (c) => (c.leaders || 0) - (inbound.get(c.id) || 0) > 0;
        for (const s of strips) {
            // One takeoff per strip per tick, up to transportsPerAirstrip in the air.
            const slots = LEADERSHIP.transportsPerAirstrip - (perStrip.get(s.id) || 0);
            if (slots <= 0 || (s.hangar?.transport || 0) <= 0) continue;
            const city = sites.find(needsFerry);
            if (!city) continue; // every city's leaders are already covered by inbound ferries
            if (dispatchFerry(w, s, city.id, bunker.id, "shelter")) {
                inbound.set(city.id, (inbound.get(city.id) || 0) + LEADERSHIP.perPlane);
            }
        }
    }
}

// Sends each ferry to whichever top city has the fewest leaders, so they spread out evenly.
// Release ends when the bunker is empty and no ferry is flying.
function releaseAssign(w, n, bunker, strips, ferries, perStrip) {
    if ((n.lead.sheltered || 0) <= 0 && !ferries.length) {
        n._evac = false;
        return;
    }
    const targets = w.cities
        .filter((c) => c.slot === n.slot && c.alive)
        .sort(cityPriority)
        .slice(0, Math.max(1, LEADERSHIP.leaderCities));
    if (!targets.length) {
        if (!ferries.length) n._evac = false; // nowhere alive to send them
        return;
    }
    // Loading ferries count too, since they haven't lowered n.lead.sheltered yet.
    const enroute = ferries.filter(
        (u) => u.mission.mode === "release" && (u.mission.phase === "toPickup" || u.mission.phase === "loading"),
    ).length;
    let unclaimed = (n.lead.sheltered || 0) - enroute * LEADERSHIP.perPlane;
    // Leaders in each city plus those already on the way.
    const fill = new Map();
    for (const c of targets) fill.set(c.id, c.leaders || 0);
    for (const u of ferries) {
        if (u.mission.mode === "release" && fill.has(u.mission.capId))
            fill.set(u.mission.capId, fill.get(u.mission.capId) + LEADERSHIP.perPlane);
    }
    for (const s of strips) {
        // One queued departure per strip per tick (see dispatchFerry).
        const slots = LEADERSHIP.transportsPerAirstrip - (perStrip.get(s.id) || 0);
        if (slots <= 0 || (s.hangar?.transport || 0) <= 0 || unclaimed <= 0) continue;
        let tgt = null,
            min = Infinity;
        for (const c of targets) {
            const f = fill.get(c.id);
            if (f < min) {
                min = f;
                tgt = c;
            }
        }
        if (!tgt) continue;
        if (dispatchFerry(w, s, tgt.id, bunker.id, "release")) {
            fill.set(tgt.id, fill.get(tgt.id) + LEADERSHIP.perPlane);
            unclaimed -= LEADERSHIP.perPlane;
        }
    }
}

function leadershipEvent(w, slot, lost, extra) {
    w.events.push({id: nextId(w, "e"), t: w.time, type: "leadership", slot, lost, ...extra});
}

// Counts leaders lost in destroyed cities, ferries and bunkers. Runs before dead units are
// removed, so a downed ferry's cargo can still be read.
export function reconcileLeadership(w) {
    for (const c of w.cities) {
        if (c.alive || !(c.leaders > 0)) continue;
        const n = nationOf(w, c.slot);
        if (n?.lead) {
            n.lead.lost += c.leaders;
            leadershipEvent(w, c.slot, c.leaders, {cityId: c.id, lng: c.lng, lat: c.lat});
        }
        c.leaders = 0;
    }
    for (const u of w.units) {
        if (u.hp > 0 || u.mission?.role !== "leadershipFerry" || !(u.mission.cargo > 0)) continue;
        const n = nationOf(w, u.slot);
        if (n?.lead) {
            n.lead.lost += u.mission.cargo;
            leadershipEvent(w, u.slot, u.mission.cargo, {lng: u.lng, lat: u.lat});
        }
        u.mission.cargo = 0;
    }
    for (const n of w.nations) {
        if (!n.lead || !(n.lead.sheltered > 0)) continue;
        if (!bunkerOf(w, n.slot)) {
            n.lead.lost += n.lead.sheltered;
            leadershipEvent(w, n.slot, n.lead.sheltered, {bunker: true});
            n.lead.sheltered = 0;
        }
    }
    for (const n of w.nations) if (n.lead && n.lead.lost > n.lead.total) n.lead.lost = n.lead.total;
}

// Leaders in a captured city are killed, not handed to the conqueror.
// Call this before changing city.slot so the loss goes to the old owner.
export function captureCityLeaders(w, city) {
    if (!(city.leaders > 0)) return;
    const n = nationOf(w, city.slot);
    if (n?.lead) {
        n.lead.lost += city.leaders;
        if (n.lead.lost > n.lead.total) n.lead.lost = n.lead.total;
        leadershipEvent(w, city.slot, city.leaders, {cityId: city.id, lng: city.lng, lat: city.lat, captured: 1});
    }
    city.leaders = 0;
}

// When the bunker is captured, every leader is lost wherever they are.
// decapitationTick in WarResolution.js then knocks the nation out.
export function decapitateNation(w, slot) {
    const n = nationOf(w, slot);
    if (!n?.lead || !n.lead.total) return;
    for (const c of w.cities) if (c.slot === slot) c.leaders = 0;
    for (const u of w.units) if (u.slot === slot && u.mission?.role === "leadershipFerry") u.mission.cargo = 0;
    n.lead.sheltered = 0;
    n.lead.lost = n.lead.total;
    leadershipEvent(w, slot, n.lead.total, {decapitated: 1});
}
