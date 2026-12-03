// Every order returns {ok: true, ...} or {error: "reason"}. Points are charged when an order
// is accepted and paid back if delivery later fails.
import {
    allowedAmmo,
    AMMO_START,
    AMPHIB_LIFT_KM,
    DIPLOMACY,
    MOVE_COST_FRAC,
    PATROL_SIZES,
    SCRAP_REFUND_FRAC,
    TECHS,
    UNITS,
    WARHEADS,
    isAttacker,
} from "../../constants/games/GameConstants.js";
import {nationOf, nextId} from "../worlds/WorldState.js";
import {
    atWar,
    inTerritory,
    industryCapOf,
    industryCountOf,
    netIncomeOf,
    placementBlocked,
} from "../worlds/WorldQueries.js";
import {recordAllianceBroken} from "../ai/diplomacy/DiplomacyLedger.js";
import {findTarget, idMapInvalidate} from "../combat/Combat.js";
import {ensureHangar, hangarCapOf} from "../aircraft/Aircraft.js";
import {landRoute, seaRoute} from "../../utils/geo/SeaRouteUtility.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {clearFollow} from "../fleets/Formation.js";

// Both sides get the start time so the AI diplomacy code knows how long the war has run.
// The caller adds any events.
function setWar(w, na, nb, a, b) {
    na.relations[b] = "war";
    nb.relations[a] = "war";
    (na._warStart || (na._warStart = {}))[b] = w.time;
    (nb._warStart || (nb._warStart = {}))[a] = w.time;
}

// Only direct allies join, not allies of allies, so one war can't spread to the whole world.
// An ally of both sides stays out.
function callToArms(w, aggressor, defender) {
    const na = nationOf(w, aggressor),
        nd = nationOf(w, defender);
    if (!na || !nd) return;
    for (const s in nd.relations) {
        if (nd.relations[s] !== "ally") continue;
        const ally = +s;
        if (ally === aggressor) continue; // allied to the aggressor too — stays out
        const nAlly = nationOf(w, ally);
        if (!nAlly || !nAlly.alive) continue;
        if (na.relations[ally] === "war" || na.relations[ally] === "ally") continue;
        setWar(w, na, nAlly, aggressor, ally);
        w.events.push({id: nextId(w, "e"), t: w.time, type: "callToArms", a: ally, b: aggressor, defender});
    }
}

export function declareWar(w, a, b) {
    const na = nationOf(w, a),
        nb = nationOf(w, b);
    if (!na || !nb || a === b) return {error: "Invalid order."};
    if (na.relations[b] === "ally") return {error: "You are allied. Break the alliance first."};
    // Nobody, human or AI, may start a war during the opening ceasefire.
    const grace = w.rules?.playerGraceSec ?? DIPLOMACY.playerGraceSec;
    if (grace > 0 && w.time < grace) return {error: "Opening grace is in effect, so no war may be declared yet."};
    setWar(w, na, nb, a, b);
    w.events.push({id: nextId(w, "e"), t: w.time, type: "war", a, b});
    // Defensive pact: an attack on b pulls b's allies in against the aggressor.
    callToArms(w, a, b);
    return {ok: true};
}

// proposeAlliance checks the ally limit before calling this.
export function formAlliance(w, a, b) {
    const na = nationOf(w, a),
        nb = nationOf(w, b);
    if (!na || !nb || a === b) return {error: "Invalid order."};
    if (atWar(w, a, b)) return {error: "You are at war with them."};
    na.relations[b] = "ally";
    nb.relations[a] = "ally";
    w.events.push({id: nextId(w, "e"), t: w.time, type: "alliance", a, b});
    return {ok: true};
}

// Every break, even the player's, is logged as a backstab, which makes later alliances
// between the two harder (see ai/diplomacy).
export function breakAlliance(w, a, b) {
    const na = nationOf(w, a),
        nb = nationOf(w, b);
    const wasAllied = (na && na.relations[b] === "ally") || (nb && nb.relations[a] === "ally");
    if (na && na.relations[b] === "ally") na.relations[b] = "peace";
    if (nb && nb.relations[a] === "ally") nb.relations[a] = "peace";
    if (wasAllied) recordAllianceBroken(w, a, b);
    w.events.push({id: nextId(w, "e"), t: w.time, type: "breakalliance", a, b});
    return {ok: true};
}

// Only clears the war flag. Real war endings go through endWar in WarResolution.js,
// which handles land, stability, events and popups.
export function makePeace(w, a, b) {
    const na = nationOf(w, a),
        nb = nationOf(w, b);
    if (na) {
        na.relations[b] = "peace";
        if (na._warStart) delete na._warStart[b];
    }
    if (nb) {
        nb.relations[a] = "peace";
        if (nb._warStart) delete nb._warStart[a];
    }
    return {ok: true};
}

// Units and warheads share one queue that builds one item at a time, in order.
// Points are paid when an item is queued.
export function ensureProd(n) {
    if (!n.ammo) n.ammo = {...AMMO_START};
    if (!n.prod) {
        n.prod = {queue: [], current: null};
        // A nation carrying the ammo-only fields folds them into the unified line.
        if (n.ammoCur)
            n.prod.current = {
                item: {
                    kind: "ammo",
                    type: n.ammoCur.type,
                    paid: WARHEADS[n.ammoCur.type].prodCost,
                },
                progress: n.ammoCur.progress || 0,
            };
        if (n.ammoQ?.length) n.prod.queue = n.ammoQ.map((t) => ({kind: "ammo", type: t, paid: WARHEADS[t].prodCost}));
        n.ammoCur = null;
        n.ammoQ = [];
    }
}

export function prodCount(n, kind, type) {
    if (!n.prod) return 0;
    const inCur = n.prod.current && n.prod.current.item.kind === kind && n.prod.current.item.type === type ? 1 : 0;
    return inCur + n.prod.queue.filter((it) => it.kind === kind && it.type === type).length;
}

// A caller that already checked the land can pass `territoryOk` to skip the territory scan.
export function queueUnit(w, slot, type, lng, lat, territoryOk) {
    const def = UNITS[type],
        n = nationOf(w, slot);
    if (!def || !n) return {error: "Invalid order."};
    ensureProd(n);
    const hasReq = (t) =>
        w.units.some((u) => u.slot === slot && u.type === t && u.hp > 0) || prodCount(n, "unit", t) > 0;
    // Tech-gated units: the unlocking research must be completed first.
    if (def.requiresTech && !n.research.done.includes(def.requiresTech)) {
        return {error: `Requires ${TECHS[def.requiresTech]?.name || def.requiresTech}.`};
    }
    // `requiresUnit` and `requires` name a unit type that must be standing or already queued,
    // such as a Space Command HQ for satellites or an army base for ground units.
    if (def.requiresUnit && !hasReq(def.requiresUnit)) return {error: `Needs a ${UNITS[def.requiresUnit].label}.`};
    if (def.requires && !hasReq(def.requires)) return {error: `Needs a ${UNITS[def.requires].label}.`};
    // Per-nation build cap (e.g. the Leadership Bunker's maxCount: 1) — living
    // units plus everything already on the line count against the limit.
    if (def.maxCount) {
        const have =
            w.units.filter((u) => u.slot === slot && u.type === type && u.hp > 0).length + prodCount(n, "unit", type);
        if (have >= def.maxCount)
            return {error: `Limited to ${def.maxCount} ${def.label}${def.maxCount > 1 ? "s" : ""}.`};
    }
    // Population limits how much industry a nation can have. Buildings already over the limit
    // are kept.
    if (def.kind === "industry") {
        const cur = n.prod.current?.item;
        const queued =
            n.prod.queue.filter((it) => it.kind === "unit" && UNITS[it.type]?.kind === "industry").length +
            (cur?.kind === "unit" && UNITS[cur.type]?.kind === "industry" ? 1 : 0);
        if (industryCountOf(w, slot) + queued >= industryCapOf(w, slot)) {
            return {error: "Industrial capacity reached. Grow your population."};
        }
    }
    // Industry is exempt from the deficit gate — building it is how you recover.
    if (netIncomeOf(w, slot) < 0 && def.kind !== "industry") return {error: "Cannot build while in deficit."};
    // Satellites can go anywhere, over any land or sea, and skip the MIN_SEP spacing rule.
    if (!def.orbital) {
        const okTerr = territoryOk === undefined ? inTerritory(w, slot, lng, lat) : !!territoryOk;
        if (!okTerr) return {error: "Outside your territory."};
        const blocked = placementBlocked(w, lng, lat, null);
        if (blocked) return {error: blocked};
    }
    const cost = def.cost;
    if (n.points < cost) return {error: "Not enough points."};
    n.points -= cost;
    n.prod.queue.push({kind: "unit", type, lng, lat, paid: cost});
    return {ok: true};
}

// The tooltip text for a locked unit, or null if it can be built. Uses queueUnit's checks
// except the ones that need a chosen spot.
export function unitLockReason(w, slot, type) {
    const def = UNITS[type],
        n = nationOf(w, slot);
    if (!def || !n) return "Invalid unit.";
    const hasReq = (t) =>
        w.units.some((u) => u.slot === slot && u.type === t && u.hp > 0) || prodCount(n, "unit", t) > 0;
    if (def.requiresTech && !n.research?.done?.includes(def.requiresTech)) {
        return `Requires ${TECHS[def.requiresTech]?.name || def.requiresTech}.`;
    }
    if (def.requiresUnit && !hasReq(def.requiresUnit)) return `Needs a ${UNITS[def.requiresUnit].label}.`;
    if (def.requires && !hasReq(def.requires)) return `Needs a ${UNITS[def.requires].label}.`;
    if (def.maxCount) {
        const have =
            w.units.filter((u) => u.slot === slot && u.type === type && u.hp > 0).length + prodCount(n, "unit", type);
        if (have >= def.maxCount) return `Limited to ${def.maxCount} ${def.label}${def.maxCount > 1 ? "s" : ""}.`;
    }
    return null;
}

// A loaded unit moves into transport.cargo and leaves the unit list, so it isn't drawn
// and doesn't fight until it lands.
export function embark(w, slot, transportId, groundUnitId) {
    const t = w.units.find((x) => x.id === transportId && x.slot === slot && x.hp > 0);
    if (!t) return {error: "Transport not found."};
    const cap = UNITS[t.type].capacity;
    if (!cap) return {error: "Not a transport."};
    const g = w.units.find((x) => x.id === groundUnitId && x.slot === slot && x.hp > 0);
    if (!g) return {error: "Ground unit not found."};
    const gd = UNITS[g.type];
    if (gd.domain !== "land" || !gd.landSpeed) return {error: "Only ground units can embark."};
    if (!t.cargo) t.cargo = [];
    if (t.cargo.length >= cap) return {error: "Transport is full."};
    if (haversine(t.lng, t.lat, g.lng, g.lat) > AMPHIB_LIFT_KM)
        return {error: "Ground unit is too far from the transport."};
    // The whole unit rides in cargo so disembark can restore it intact.
    const i = w.units.indexOf(g);
    w.units.splice(i, 1);
    idMapInvalidate(w.units); // in-place removal of a living unit — see idMapOf
    g.route = null;
    g.dest = null;
    t.cargo.push(g);
    return {ok: true, cargo: t.cargo.length};
}

// The transport must be within AMPHIB_LIFT_KM of the drop point. Units that find no room
// nearby stay on board.
export function disembark(w, slot, transportId, lng, lat) {
    const t = w.units.find((x) => x.id === transportId && x.slot === slot && x.hp > 0);
    if (!t) return {error: "Transport not found."};
    if (!UNITS[t.type].capacity) return {error: "Not a transport."};
    if (!t.cargo || !t.cargo.length) return {error: "Nothing embarked."};
    if (haversine(t.lng, t.lat, lng, lat) > AMPHIB_LIFT_KM) return {error: "Landing point is out of range."};
    if (!inTerritory(w, slot, lng, lat)) return {error: "Land only in your own territory."};
    const landed = [];
    for (const g of [...t.cargo]) {
        let spot = null;
        for (let k = 0; k < 12 && !spot; k++) {
            const dl = lng + (k ? Math.cos(k) * 0.4 * k * 0.35 : 0),
                da = lat + (k ? Math.sin(k) * 0.4 * k * 0.35 : 0);
            if (!placementBlocked(w, dl, da, null)) spot = {lng: dl, lat: da};
        }
        if (!spot) break; // no room left ashore — keep the rest embarked
        g.lng = spot.lng;
        g.lat = spot.lat;
        g.route = null;
        g.dest = null;
        w.units.push(g);
        landed.push(g.id);
    }
    t.cargo = t.cargo.filter((g) => !landed.includes(g.id));
    if (!landed.length) return {error: "No room to land ashore here."};
    return {ok: true, landed: landed.length};
}

// Moves a unit instantly for MOVE_COST_FRAC of its cost, under the same rules as building there.
// Ships and ground units travel with setSail or setMarch instead.
export function moveUnit(w, slot, unitId, lng, lat, territoryOk) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u) return {error: "Unit not found."};
    // Satellites can move anywhere, skipping the spacing and territory rules, and
    // resume orbiting from the new spot.
    const orbital = !!UNITS[u.type]?.orbital;
    if (!orbital) {
        const okTerr = territoryOk === undefined ? inTerritory(w, slot, lng, lat) : !!territoryOk;
        if (!okTerr) return {error: "Outside your territory."};
        const blocked = placementBlocked(w, lng, lat, unitId);
        if (blocked) return {error: blocked};
    }
    const n = nationOf(w, slot);
    const cost = Math.round(UNITS[u.type].cost * MOVE_COST_FRAC);
    if (n.points < cost) return {error: "Not enough points to relocate."};
    n.points -= cost;
    u.lng = lng;
    u.lat = lat;
    return {ok: true, cost};
}

export function setSail(w, slot, unitId, lng, lat) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u) return {error: "Unit not found."};
    if (!UNITS[u.type].navalSpeed) return {error: "Not a ship."};
    // Steer around the player's other ships rather than through them, unless they are
    // the destination.
    const avoid = w.units.filter((x) => x.slot === slot && x.id !== unitId && x.hp > 0 && UNITS[x.type]?.navalSpeed);
    const route = seaRoute(u.lng, u.lat, lng, lat, {avoid});
    if (!route) return {error: "No sea route to there."};
    u.route = route;
    u.dest = {...route[route.length - 1]};
    clearFollow(u); // a manual sail order breaks the ship out of formation
    return {ok: true};
}

// The ship stays in formation (see Formation.js) until given another order.
// A follow that would loop back to the same ship is refused.
export function setFollow(w, slot, unitId, targetId) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u) return {error: "Unit not found."};
    if (!UNITS[u.type].navalSpeed) return {error: "Not a ship."};
    if (!targetId || targetId === unitId) return {error: "Pick another ship to follow."};
    const t = w.units.find((x) => x.id === targetId && x.slot === slot);
    if (!t || t.hp <= 0) return {error: "That ship isn't there."};
    if (!UNITS[t.type].navalSpeed) return {error: "Ships can only follow other ships."};
    // If the target's follow chain leads back to this ship, the order would loop.
    for (let cur = t, hops = 0; cur && hops < 64; hops++) {
        if (cur.id === unitId) return {error: "That would loop the formation."};
        cur = cur.followId ? w.units.find((x) => x.id === cur.followId) : null;
    }
    u.followId = targetId;
    u.dest = null;
    u.route = null;
    u._fRoute = null;
    u._fAnchor = null;
    return {ok: true};
}

export function stopFollow(w, slot, unitId) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (u) clearFollow(u);
    return {ok: true};
}

// Ground march order — the land mirror of setSail: free, continuous movement
// along a route plotted over land at the unit's landSpeed. stopSail halts both.
export function setMarch(w, slot, unitId, lng, lat) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u) return {error: "Unit not found."};
    if (!UNITS[u.type].landSpeed) return {error: "Not a ground unit."};
    const route = landRoute(u.lng, u.lat, lng, lat);
    if (!route) return {error: "No land route to there."};
    u.route = route;
    u.dest = {...route[route.length - 1]};
    clearFollow(u); // a manual march order drops any formation order
    return {ok: true};
}

export function stopSail(w, slot, unitId) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (u) {
        u.dest = null;
        u.route = null;
        clearFollow(u); // All Stop also drops any formation order
    }
    return {ok: true};
}

// Set an airbase's fighter patrol pattern (0 = stand down, else 2- or 4-ship).
export function setPatrolSize(w, slot, unitId, size) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u || !UNITS[u.type].wing) return {error: "Not an airbase."};
    if (!PATROL_SIZES.includes(size)) return {error: "Invalid patrol size."};
    ensureHangar(w, u);
    u.patrolSize = size;
    return {ok: true, patrolSize: size};
}

// "hostile" attacks any enemy in range; "defensive" fires only when fired on. Other units
// fire only on an attack order or battle plan.
export function setStance(w, slot, unitId, stance) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u) return {error: "Unit not found."};
    const def = UNITS[u.type];
    if (!def.airSpeed && !def.wing) return {error: "This unit has no engagement stance."};
    if (stance !== "hostile" && stance !== "defensive") return {error: "Invalid stance."};
    u.stance = stance;
    return {ok: true, stance};
}

// Toggle the base's AWACS orbit on or off.
export function setAwacsPatrol(w, slot, unitId, on) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u || !UNITS[u.type].wing) return {error: "Not an airbase."};
    ensureHangar(w, u);
    u.awacsPatrol = on == null ? !u.awacsPatrol : !!on;
    return {ok: true, awacsPatrol: u.awacsPatrol};
}

// Dismantles a unit, refunding SCRAP_REFUND_FRAC of its build cost.
export function scrapUnit(w, slot, unitId) {
    const i = w.units.findIndex((u) => u.id === unitId && u.slot === slot);
    if (i < 0) return {error: "Unit not found."};
    const u = w.units[i];
    const n = nationOf(w, slot);
    if (n) n.points += Math.floor((UNITS[u.type].cost || 0) * SCRAP_REFUND_FRAC);
    w.units.splice(i, 1);
    idMapInvalidate(w.units); // in-place removal of a living unit — see idMapOf
    return {ok: true};
}

export function commandAttack(w, unitId, targetId) {
    const u = w.units.find((x) => x.id === unitId);
    if (!u) return {error: "Target is gone."};
    if (!isAttacker(UNITS[u.type])) return {error: "Not an offensive unit."};
    if (targetId == null) {
        u.targetId = null;
        return {ok: true};
    }
    const t = findTarget(w, targetId);
    if (!t) return {error: "Target is gone."};
    // Only a nation at war can be attacked; neutrals never can.
    if (!atWar(w, u.slot, t.slot)) return {error: "Not at war with that nation."};
    // Units with targets:"land" can't attack ships or anything that flies.
    if (UNITS[u.type].targets === "land" && t.kind === "unit") {
        const td = UNITS[t.ref.type];
        if (td.domain === "sea" || td.airSpeed) return {error: "Ground forces cannot engage naval or air targets."};
    }
    u.targetId = targetId;
    return {ok: true};
}

// Total accounted airframes of a type for a base: stock + airborne + on the line.
export function hangarCount(w, n, baseId, type) {
    const base = w.units.find((b) => b.id === baseId && b.hp > 0);
    const stock = base?.hangar?.[type] || 0;
    const live = w.units.filter((u) => u.baseId === baseId && u.type === type && u.hp > 0).length;
    const cur = n.prod?.current?.item;
    const queued =
        (cur?.forBase === baseId && cur?.type === type ? 1 : 0) +
        (n.prod?.queue || []).filter((it) => it.forBase === baseId && it.type === type).length;
    return stock + live + queued;
}

// Order a replacement aircraft for a base — joins the production line and is
// delivered into the base's hangar stock when it completes.
export function queueAircraft(w, slot, baseId, type) {
    const n = nationOf(w, slot);
    const base = w.units.find((b) => b.id === baseId && b.slot === slot && b.hp > 0);
    if (!n || !base || !UNITS[base.type]?.wing) return {error: "Not an airbase."};
    const cap = hangarCapOf(base.type, type);
    if (!cap) return {error: "That aircraft can't operate from this base."};
    ensureHangar(w, base);
    if (hangarCount(w, n, baseId, type) >= cap) return {error: "The hangar is at capacity for that type."};
    if (netIncomeOf(w, slot) < 0) return {error: "Cannot build while in deficit."};
    const cost = UNITS[type].cost;
    if (n.points < cost) return {error: "Not enough points."};
    n.points -= cost;
    n.prod.queue.push({kind: "unit", type, forBase: baseId, paid: cost});
    return {ok: true};
}

export function queueAmmo(w, slot, type) {
    const n = nationOf(w, slot),
        wh = WARHEADS[type];
    if (!n || !wh) return {error: "Invalid order."};
    ensureProd(n);
    if (n.points < wh.prodCost) return {error: "Not enough points."};
    n.points -= wh.prodCost;
    n.prod.queue.push({kind: "ammo", type, paid: wh.prodCost});
    return {ok: true};
}

// index -1 cancels the item currently on the line (progress is lost); any other
// index cancels a queued item. Either way the points paid come back.
export function cancelProd(w, slot, index) {
    const n = nationOf(w, slot);
    if (!n) return {error: "Invalid order."};
    ensureProd(n);
    if (index === -1) {
        if (!n.prod.current) return {error: "Nothing is building."};
        n.points += n.prod.current.item.paid || 0;
        n.prod.current = null;
        return {ok: true};
    }
    if (index < 0 || index >= n.prod.queue.length) return {error: "Invalid order."};
    const it = n.prod.queue.splice(index, 1)[0];
    n.points += it.paid || 0;
    return {ok: true};
}

export function setWarhead(w, slot, unitId, type) {
    const u = w.units.find((x) => x.id === unitId && x.slot === slot);
    if (!u || UNITS[u.type].kind !== "offense" || !WARHEADS[type]) return {error: "Invalid order."};
    // A launcher can only load the warheads on its allow-list.
    if (!allowedAmmo(u.type).includes(type)) return {error: "This launcher can't carry that warhead."};
    u.warhead = type;
    return {ok: true};
}
