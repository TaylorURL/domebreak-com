// The only AI stage that changes the world. It carries out the other stages' choices through the same
// commands the human player uses.
import {HANGAR_SPEC, UNITS, WARHEADS} from "../../../constants/games/GameConstants.js";
import {allowedAmmo, initialWarhead} from "../../warheads/Warhead.js";
import {haversine} from "../../../utils/geo/GeodesicUtility.js";
import {rand} from "../../worlds/WorldState.js";
import {atWar, nearestAnnexTarget, netIncomeOf} from "../../worlds/WorldQueries.js";
import {findTarget} from "../../combat/Combat.js";
import {
    breakAlliance,
    commandAttack,
    declareWar,
    hangarCount,
    queueAircraft,
    queueUnit,
    scrapUnit,
    setAwacsPatrol,
    setMarch,
    setPatrolSize,
} from "../../production/Production.js";
import {queueAmmo} from "../../production/ProductionLine.js";
import {offerPeace, proposeAlliance} from "../../diplomacy/WarResolution.js";
import {pickScrapCandidate} from "../economy/Scrap.js";
import {ensureDiplo, recordPeaceDeclined, rel} from "../diplomacy/DiplomacyLedger.js";
import {BUDGET, FIRES, THINK, WANTS} from "../../../constants/ai/AITuningConstants.js";

const lineBusy = (n) => (n.prod.current ? 1 : 0) + n.prod.queue.length;

// Deliberate divestment, capped per think so a deficit never triggers a fire sale.
export function executeScrap(w, frame, bias) {
    let scrapped = 0;
    while (scrapped < BUDGET.scrapMaxPerThink) {
        const victim = pickScrapCandidate(frame, bias);
        if (!victim || !scrapUnit(w, frame.me.slot, victim.id).ok) break;
        frame.me.units = frame.me.units.filter((u) => u.id !== victim.id);
        // Keep the wants memo honest for anything that counts units later in
        // this same think (readiness, defenderCount).
        if (frame._have?.[victim.type]) frame._have[victim.type]--;
        scrapped++;
    }
    return scrapped;
}

// Queues each buy. Production.js checks every order again and a refused one is skipped; only the
// territory check is skipped, since the placer already chose valid ground.
export function executeBuys(w, frame, buys, place) {
    const n = frame.n;
    for (const buy of buys) {
        if (lineBusy(n) >= THINK.queueMax) break;
        if (buy.kind === "ammo") {
            queueAmmo(w, n.slot, buy.type);
            continue;
        }
        const p = place(buy.type);
        if (!p) continue;
        queueUnit(w, n.slot, buy.type, p.lng, p.lat, true);
    }
}

// Keep every base's hangar stocked, to the lower of the base's own complement
// and WANTS.hangarTargets. A type absent from hangarTargets is never stocked.
export function executeHangar(w, frame) {
    const n = frame.n;
    if (netIncomeOf(w, n.slot) < 0) return;
    for (const base of frame.me.units) {
        if (base.hp <= 0 || !UNITS[base.type].wing) continue;
        const spec = HANGAR_SPEC[base.type];
        if (!spec) continue;
        for (const type of Object.keys(spec)) {
            if (lineBusy(n) >= THINK.queueMax) return;
            const desired = Math.min(spec[type] || 0, WANTS.hangarTargets[type] || 0);
            if (desired <= 0) continue;
            // Count per base, so planes queued for one airstrip don't stop another from ordering its own.
            if (hangarCount(w, n, base.id, type) >= desired) continue;
            if (n.points < (UNITS[type]?.cost || 0) + 20) continue;
            queueAircraft(w, n.slot, base.id, type);
        }
    }
}

// Starts or stops each base's air patrols to match the doctrine, so patrols end when the war does.
export function executePatrols(w, frame, policy) {
    for (const u of frame.me.units) {
        if (u.hp <= 0 || !UNITS[u.type].wing) continue;
        const size = policy.size || 0;
        if ((u.patrolSize || 0) !== size) setPatrolSize(w, frame.me.slot, u.id, size);
        if (!u.awacsPatrol !== !policy.awacs) setAwacsPatrol(w, frame.me.slot, u.id, !!policy.awacs);
    }
}

// How many other enemy targets sit within a cluster round's spread of the aim point. A lone target
// returns 0, where cluster would be wasted.
function clusterPocket(w, slot, target) {
    const splash = WARHEADS.cluster?.splash || 240;
    let near = 0;
    for (const c of w.cities) {
        if (!c.alive || c.id === target.ref.id || !atWar(w, slot, c.slot)) continue;
        if (haversine(target.lng, target.lat, c.lng, c.lat) <= splash) near++;
    }
    for (const other of w.units) {
        if (other.hp <= 0 || other.id === target.ref.id || !atWar(w, slot, other.slot)) continue;
        if (haversine(target.lng, target.lat, other.lng, other.lat) <= splash) near++;
    }
    return near;
}

// Picks the warhead for a new fire order. It is chosen once per order; choosing again every think
// would push the odds toward certain.
function rollWarhead(w, n, u, assignment) {
    const def = UNITS[u.type];
    if (!def.warheads) return;
    const allowed = allowedAmmo(u.type);
    const stocked = (t) => (n.ammo[t] || 0) > 0;
    const target = findTarget(w, assignment.targetId);
    const bunkerKill =
        assignment.goal === "decap" &&
        target?.kind === "unit" &&
        (target.ref?.type === "bunker" || target.ref?.type === "spacehq");
    if (bunkerKill) {
        for (const t of ["thermo", "thermomirv"]) {
            if (allowed.includes(t) && stocked(t)) {
                u.warhead = t;
                return;
            }
        }
    }
    // Crowded targets may get a cluster round, more likely the more crowded, but never certain. Decap
    // strikes never do: killing leaders needs all the damage on one point.
    if (assignment.goal !== "decap" && target && allowed.includes("cluster") && stocked("cluster")) {
        const near = clusterPocket(w, n.slot, target);
        if (near >= FIRES.clusterMinTargets) {
            const chance = Math.min(
                FIRES.clusterChanceMax,
                FIRES.clusterChance + FIRES.clusterDensityStep * (near - FIRES.clusterMinTargets),
            );
            if (rand(w) < chance) {
                u.warhead = "cluster";
                return;
            }
        }
    }
    const sig = def.signature;
    if (sig && allowed.includes(sig) && stocked(sig)) {
        const chance = sig === "hgv" ? FIRES.hgvChance : sig === "sicbm" ? FIRES.sicbmChance : FIRES.thermoChance;
        const boost = assignment.goal === "cityStrike" || assignment.goal === "decap" ? 1.5 : 1;
        if (rand(w) < Math.min(1, chance * boost)) {
            u.warhead = sig;
            return;
        }
    }
    if (allowed.includes("standard")) u.warhead = "standard";
}

// An empty magazine falls back to Standard rather than jamming the tube.
function magazineFallback(n, u) {
    if (!UNITS[u.type].warheads) return;
    const wh = u.warhead || initialWarhead(u.type);
    if (!(n.ammo[wh] > 0) && allowedAmmo(u.type).includes("standard") && (n.ammo.standard || 0) > 0) {
        u.warhead = "standard";
    }
}

// Gives units their fire orders and stops any unit firing at an enemy this nation is asking for peace.
export function applyFires(w, frame, solved) {
    const n = frame.n;
    for (const u of frame.me.units) {
        const def = UNITS[u.type];
        if (def.kind !== "offense" || def.targets === "land") continue;
        const a = solved.assignments.get(u.id);
        if (a) {
            if (u.targetId !== a.targetId) {
                rollWarhead(w, n, u, a);
                commandAttack(w, u.id, a.targetId);
            }
            magazineFallback(n, u);
            continue;
        }
        magazineFallback(n, u);
        if (u.targetId) {
            // Also clear orders left from ended wars; a unit still marked as fighting can never be
            // scrapped.
            const t = findTarget(w, u.targetId);
            if (!t || !atWar(w, frame.me.slot, t.slot) || solved.holdFoes.has(t.slot)) {
                commandAttack(w, u.id, null);
            }
        }
    }
}

// Idle ground units, artillery included, march on the nearest enemy city. At peace, units that can
// capture march on the nearest neutral city to annex it instead.
export function executeGround(w, frame, warPlans) {
    const captureFoes = new Set();
    for (const foe in warPlans) if (warPlans[foe].goal === "capture") captureFoes.add(+foe);
    for (const u of frame.me.units) {
        const def = UNITS[u.type];
        const ground = def.capture || (def.targets === "land" && def.landSpeed);
        if (u.dest || u.hp <= 0 || !ground) continue;
        let best = null,
            bd = Infinity;
        for (const c of w.cities) {
            if (!c.alive || c.slot === frame.me.slot || !atWar(w, frame.me.slot, c.slot)) continue;
            const d = haversine(u.lng, u.lat, c.lng, c.lat) * (captureFoes.has(c.slot) ? 0.5 : 1);
            if (d < bd) {
                bd = d;
                best = c;
            }
        }
        if (best) {
            setMarch(w, frame.me.slot, u.id, best.lng, best.lat);
            commandAttack(w, u.id, best.id);
            continue;
        }
        // No war target: only flag-planting units (infantry/tank) go annexing —
        // artillery holds home rather than marching alone into neutral ground.
        if (!def.capture) continue;
        const neutral = nearestAnnexTarget(w, frame.me.slot, u.lng, u.lat);
        if (neutral) setMarch(w, frame.me.slot, u.id, neutral.lng, neutral.lat);
    }
}

// Carries out the diplomacy choices and records each in the ledger.
export function executeDiplomacy(w, frame, actions) {
    const n = frame.n;
    const d = ensureDiplo(n);
    for (const action of actions) {
        const to = action.to;
        if (action.kind === "offerPeace") {
            d.suing[to] = w.time;
            const r = offerPeace(w, n.slot, to);
            if (r?.refused) recordPeaceDeclined(w, n.slot, to);
        } else if (action.kind === "proposeAlliance") {
            (d.askAlly ??= {})[to] = w.time;
            proposeAlliance(w, n.slot, to);
        } else if (action.kind === "breakAlliance") {
            breakAlliance(w, n.slot, to); // the mechanic itself records the backstab on both ledgers
        } else if (action.kind === "declareWar") {
            const r = declareWar(w, n.slot, to);
            if (r?.ok) {
                rel(n, to).lastWarAt = w.time;
                const foe = w.nations.find((x) => x.slot === to);
                if (foe) rel(foe, n.slot).lastWarAt = w.time;
            }
        }
    }
}
