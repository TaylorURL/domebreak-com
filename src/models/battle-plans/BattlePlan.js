// Turns a battle plan (attacker types, targets, range) into which unit fires at what, plus the ammo it
// wants built. It only reads the world and never changes it.
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {BATTLE_PLAN, STRIKE, UNITS, WARHEADS} from "../../constants/games/GameConstants.js";
import {isAttacker} from "../units/Unit.js";
import {initialWarhead} from "../warheads/Warhead.js";
import {atWar} from "../worlds/WorldQueries.js";
import {unitLockReason} from "../production/Production.js";
import {cmpStr} from "../../utils/collections/CollectionUtility.js";

// The warhead an offense unit will actually fire — its loaded payload, or the
// platform's default if it has never been set.
export function loadedWarhead(u) {
    return u.warhead || initialWarhead(u.type);
}

// Effective one-shot damage of an offense unit: base platform damage × the
// loaded warhead's yield multiplier.
export function shotDamage(_w, u) {
    const def = UNITS[u.type];
    // A sortie platform (airstrip) has no weapon of its own — its "shot" is the
    // bomber package it launches, so rate it by the package's combined payload.
    if (def.sortieKm) return (UNITS.bomber.damage || 0) * STRIKE.bombersPerSortie;
    const wh = WARHEADS[loadedWarhead(u)] || WARHEADS.standard;
    return (def.damage || 0) * (wh.dmgMult ?? 1);
}

// How far a unit can strike under this plan. The plan's range setting can shorten its reach, never
// extend it.
export function reachKm(_w, u, engagementKm) {
    // A sortie platform reaches as far as its bombers fly (sortieKm), not its
    // runway footprint (range); every other platform uses its hardware range.
    const hw = UNITS[u.type].sortieKm || UNITS[u.type].range || 0;
    const dial = Number.isFinite(engagementKm) ? engagementKm : BATTLE_PLAN.maxEngagementKm;
    return Math.min(hw, dial);
}

// Ground-war engagement rule, mirrored from commandAttack: units that fight the
// ground war (targets:"land") may never be tasked against naval or air targets.
function canEngage(u, tgt) {
    if (UNITS[u.type].targets !== "land") return true;
    if (tgt.kind !== "unit") return true; // cities / land assets are fine
    const td = UNITS[tgt.type];
    return !(td?.domain === "sea" || td?.airSpeed);
}

// The player's live attack units of the plan's types, sorted by id. Planes are left out (their airstrip
// counts instead). The AI uses `plan.excludeIds` to skip units another plan already took.
function planAttackers(w, plan, mySlot) {
    const types = new Set(plan.attackerTypes || []);
    return w.units
        .filter(
            (u) =>
                u.slot === mySlot &&
                u.hp > 0 &&
                isAttacker(UNITS[u.type]) &&
                !UNITS[u.type].airSpeed &&
                types.has(u.type) &&
                !plan.excludeIds?.has(u.id),
        )
        .sort(cmpStr((u) => u.id));
}

// The attacker types the Battle Planning screen offers: any attack type the nation has, is building or
// could build, plus types a plan already picked. Planes are left out; the airstrip stands in for them.
export function planAttackerTypeOptions(w, mySlot, plans = []) {
    const types = new Set();
    for (const u of w.units) {
        if (u.slot === mySlot && u.hp > 0 && isAttacker(UNITS[u.type]) && !UNITS[u.type].airSpeed) types.add(u.type);
    }
    const n = w.nations.find((x) => x.slot === mySlot);
    const line = [...(n?.prod?.current ? [n.prod.current.item] : []), ...(n?.prod?.queue || [])];
    for (const it of line) {
        if (it.kind === "unit" && !it.forBase && isAttacker(UNITS[it.type]) && !UNITS[it.type].airSpeed)
            types.add(it.type);
    }
    for (const [type, def] of Object.entries(UNITS)) {
        if (isAttacker(def) && !def.airSpeed && !unitLockReason(w, mySlot, type)) types.add(type);
    }
    for (const p of plans)
        for (const t of p.attackerTypes || []) if (isAttacker(UNITS[t]) && !UNITS[t].airSpeed) types.add(t);
    return [...types].sort();
}

// The target category of a city or unit, or null for types a plan can't target, like aircraft.
export function targetCategoryOf(kind, type) {
    if (kind === "city") return "city";
    for (const cat of BATTLE_PLAN.targetCategories) if (cat.types && cat.types.includes(type)) return cat.id;
    return null;
}

// How many enemy targets of each category exist right now, for the ×N badges on the target picker.
// Uses the same rules as planTargets.
export function liveTargetCounts(w, mySlot, targetNations) {
    const nations = targetNations?.length ? new Set(targetNations) : null;
    const nationOk = (slot) => (!nations || nations.has(slot)) && atWar(w, mySlot, slot);
    const counts = {};
    for (const c of w.cities) if (c.alive && nationOk(c.slot)) counts.city = (counts.city || 0) + 1;
    for (const u of w.units) {
        if (u.hp <= 0 || !nationOk(u.slot)) continue;
        const cat = targetCategoryOf("unit", u.type);
        if (cat) counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
}

// Enemy cities and units in the plan's categories, each with hp and a damage tally. `plan.targetNations`
// can narrow the list to some enemies, but a nation at peace never appears.
export function planTargets(w, plan, mySlot) {
    const cats = new Set(plan.targetTypes || []);
    const nations = plan.targetNations?.length ? new Set(plan.targetNations) : null;
    const nationOk = (slot) => (!nations || nations.has(slot)) && atWar(w, mySlot, slot);
    const out = [];
    if (cats.has("city")) {
        for (const c of w.cities) {
            if (!c.alive || !nationOk(c.slot)) continue;
            out.push({
                id: c.id,
                kind: "city",
                type: undefined,
                slot: c.slot,
                lng: c.lng,
                lat: c.lat,
                hp: c.hp ?? c.maxHp ?? 0,
                alloc: 0,
            });
        }
    }
    for (const u of w.units) {
        if (u.hp <= 0 || !nationOk(u.slot)) continue;
        const cat = targetCategoryOf("unit", u.type);
        if (cat && cats.has(cat))
            out.push({id: u.id, kind: "unit", type: u.type, slot: u.slot, lng: u.lng, lat: u.lat, hp: u.hp, alloc: 0});
    }
    return out;
}

// Gives each attacker one target, adding attackers only until a target's hp is covered (unless
// plan.overkill) and spreading fire across enemy nations. Also returns ammoWanted for auto-resupply.
export function solvePlan(w, plan, mySlot) {
    const attackers = planAttackers(w, plan, mySlot);
    const targets = planTargets(w, plan, mySlot);
    const assignments = new Map(); // unitId -> targetId
    const idle = [],
        outOfRange = [];
    const allocByNation = new Map(); // enemy slot -> total damage committed

    for (const u of attackers) {
        const reach = reachKm(w, u, plan.engagementKm);
        const dmg = shotDamage(w, u);
        const inReach = targets.filter((t) => canEngage(u, t) && haversine(u.lng, u.lat, t.lng, t.lat) <= reach);
        if (!inReach.length) {
            outOfRange.push(u.id);
            continue;
        }
        const pool = plan.overkill ? inReach : inReach.filter((t) => t.alloc < t.hp);
        if (!pool.length) {
            idle.push(u.id);
            continue;
        }
        pool.sort((a, b) => {
            const na = allocByNation.get(a.slot) || 0,
                nb = allocByNation.get(b.slot) || 0;
            if (na !== nb) return na - nb; // least-hit enemy nation first
            const da = haversine(u.lng, u.lat, a.lng, a.lat),
                db = haversine(u.lng, u.lat, b.lng, b.lat);
            if (Math.abs(da - db) > 1e-6) return da - db; // then nearest
            return b.hp - b.alloc - (a.hp - a.alloc); // then most-still-standing
        });
        const t = pool[0];
        assignments.set(u.id, t.id);
        t.alloc += dmg;
        allocByNation.set(t.slot, (allocByNation.get(t.slot) || 0) + dmg);
    }

    const ammoWanted = {}; // warhead type -> shots the plan wants ready
    for (const u of attackers) {
        if (!assignments.has(u.id) || !UNITS[u.type].warheads) continue;
        const wh = loadedWarhead(u);
        ammoWanted[wh] = (ammoWanted[wh] || 0) + 1;
    }

    // damagePerVolley adds up every attacker with a target in range; volleysToClear is roughly how many
    // volleys it takes to destroy every target.
    const outSet = new Set(outOfRange);
    const targetHpLive = targets.reduce((s, t) => s + Math.max(0, t.hp), 0);
    let damagePerVolley = 0;
    for (const u of attackers) if (!outSet.has(u.id)) damagePerVolley += shotDamage(w, u);
    const volleysToClear = damagePerVolley > 0 && targetHpLive > 0 ? Math.ceil(targetHpLive / damagePerVolley) : null;

    return {
        assignments,
        ammoWanted,
        idle,
        outOfRange,
        attackerCount: attackers.length,
        firing: assignments.size,
        targetsLive: targets.length,
        targetsCovered: targets.filter((t) => t.alloc > 0).length,
        targetHpLive,
        damagePerVolley,
        volleysToClear,
    };
}

// Map preview lines, targets and attacker rings, from the same solve the reconciler fires, so the
// preview matches what will shoot.
export function planPreview(w, plan, mySlot) {
    const attackers = planAttackers(w, plan, mySlot);
    const targets = planTargets(w, plan, mySlot);
    const {assignments} = solvePlan(w, plan, mySlot);
    const byId = new Map(attackers.map((u) => [u.id, u]));
    const tById = new Map(targets.map((t) => [t.id, t]));
    const arcs = [];
    const hit = new Set(); // target ids an attacker is committed against
    for (const [uid, tid] of assignments) {
        const u = byId.get(uid),
            t = tById.get(tid);
        if (u && t) {
            arcs.push({from: [u.lng, u.lat], to: [t.lng, t.lat]});
            hit.add(tid);
        }
    }
    return {
        arcs,
        attackers: attackers.map((u) => ({
            id: u.id,
            lng: u.lng,
            lat: u.lat,
            reachKm: reachKm(w, u, plan.engagementKm),
            assigned: assignments.has(u.id),
        })),
        // `hit` distinguishes a target a plan is actually firing on from one that's live
        // but unreached (out of range, or saturated) — the overlay draws the two apart.
        targets: targets.map((t) => ({id: t.id, lng: t.lng, lat: t.lat, hit: hit.has(t.id)})),
    };
}

// For the "Fit" button: the shortest range that still reaches every target its nearest attacker can hit,
// rounded up to the slider step. Null when there is nothing to fit.
export function suggestEngagementKm(w, plan, mySlot) {
    const attackers = planAttackers(w, plan, mySlot);
    const targets = planTargets(w, plan, mySlot);
    if (!attackers.length || !targets.length) return null;
    let far = 0;
    for (const t of targets) {
        let near = Infinity;
        for (const u of attackers) {
            if (!canEngage(u, t)) continue;
            const hw = reachKm(w, u, BATTLE_PLAN.maxEngagementKm); // true hardware reach, dial ignored
            const d = haversine(u.lng, u.lat, t.lng, t.lat);
            if (d <= hw) near = Math.min(near, d);
        }
        if (near !== Infinity) far = Math.max(far, near);
    }
    if (far <= 0) return null;
    const step = BATTLE_PLAN.engagementStepKm;
    return Math.min(BATTLE_PLAN.maxEngagementKm, Math.max(BATTLE_PLAN.minEngagementKm, Math.ceil(far / step) * step));
}

// Battle plans are saved on the world; the UI reads and writes them only through these two functions.

// Loads saved plans. `fireNonce` resets so a loaded one-shot plan doesn't fire on its own; `armed` is
// kept, so a plan armed in peacetime fires once war starts.
export function readBattlePlans(w) {
    const bp = w?.battlePlans;
    // `armed` is standing-only; force it off for any non-standing plan so a plan
    // armed and then switched to one-shot doesn't restore stuck "on".
    const plans = Array.isArray(bp?.plans)
        ? bp.plans.map((p) => ({...p, fireNonce: 0, armed: p.mode === "standing" && !!p.armed}))
        : [];
    const activeId = bp?.activeId ?? null;
    return {plans, activeId};
}

// Copies the UI's plans onto the world so the next save keeps them. The tick never reads this field.
export function writeBattlePlans(w, plans, activeId) {
    if (!w) return;
    w.battlePlans = {plans: Array.isArray(plans) ? plans : [], activeId: activeId ?? null};
}
