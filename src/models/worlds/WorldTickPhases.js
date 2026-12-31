// The phases of one tick. step() in WorldTick.js calls them in order.
import {
    DEFAULT_BUILD_TIME,
    DEFAULT_HIT_PROB,
    DEFAULT_RELOAD,
    DIPLOMACY,
    FALLOUT,
    INTERCEPT_CAP,
    INTERCEPT_KILL_RADIUS_KM,
    INTERCEPTOR_SPEED,
    LASER_DWELL_SEC,
    MIRV_SPLIT_AT,
    MISSILE_SPEED,
    UNITS,
    WARHEADS,
} from "../../constants/games/GameConstants.js";
import {haversine, withinKm} from "../../utils/geo/GeodesicUtility.js";
import {nationOf, nextId, rand} from "./WorldState.js";
import {clamp01} from "../../utils/math/MathUtility.js";
import {offsetKmPolar, unwrapLng} from "../../utils/geo/GeoUtility.js";
import {
    airborne,
    alliedSlots,
    defenseRange,
    defenseMinRange,
    falloutIntensity,
    falloutProximity,
    netIncomeFromAgg,
    sensorsCover,
    sensorsOf,
    slotEconomyAggregates,
} from "./WorldQueries.js";
import {
    advanceHoming,
    findTarget,
    leadInterceptPoint,
    mirvSplit,
    resolveHit,
    targetIndexOf,
    trackPoint,
} from "../combat/Combat.js";
import {ensureProd} from "../production/ProductionLine.js";
import {reconcileLeadership, updateCommand} from "../leadership/Leadership.js";
import {spawnQueuedUnit} from "./WorldTickSpawn.js";

export {growCities, healCities, populationTrendOf} from "./WorldTickCities.js";
export {stepMovement} from "./WorldTickMovement.js";

// Phase 1: income, then each nation's production line moves forward.
export function stepEconomy(w, dt) {
    // Refresh each nation's leadership command factor before the economy reads it
    // (the income formula scales by n.commandMult).
    updateCommand(w);
    // One pass for every nation's income: netIncomeOf scans every city and unit again for each nation.
    const agg = slotEconomyAggregates(w);
    for (const n of w.nations)
        if (n.alive) n.points = Math.max(0, n.points + netIncomeFromAgg(n, agg.get(n.slot)) * dt);

    for (const n of w.nations) {
        if (!n.alive) continue;
        ensureProd(n);
        const pr = n.prod;
        if (!pr.current && pr.queue.length) pr.current = {item: pr.queue.shift(), progress: 0};
        if (pr.current) {
            const it = pr.current.item;
            const t = it.kind === "ammo" ? WARHEADS[it.type].prodTime : UNITS[it.type].buildTime || DEFAULT_BUILD_TIME;
            pr.current.progress += dt / t;
            if (pr.current.progress >= 1) {
                if (it.kind === "ammo") n.ammo[it.type] = (n.ammo[it.type] || 0) + 1;
                else spawnQueuedUnit(w, n, it);
                w.events.push({
                    id: nextId(w, "e"),
                    t: w.time,
                    type: "built",
                    slot: n.slot,
                    kind: it.kind,
                    unit: it.type,
                });
                pr.current = null;
            }
        }
    }
}

// Phase 3: missiles fly, split into MIRVs, get shot at by air defense, and hit.
export function stepCombat(w, dt) {
    // Defenses grouped by nation, so each missile only checks the defenders of its
    // target and their allies instead of every unit.
    const defBySlot = new Map();
    for (const d of w.units) {
        // Fighters flying a leadership escort are not air-defense batteries — skip
        // them so they hold formation instead of peeling off to fire interceptors.
        if (d.hp <= 0 || UNITS[d.type].kind !== "defense" || d.mission?.role === "leadershipEscort") continue;
        let arr = defBySlot.get(d.slot);
        if (!arr) defBySlot.set(d.slot, (arr = []));
        arr.push(d);
    }
    // Cached per tick: defenseRange() is slow, and calling it for each missile stalls big salvos.
    const idx = targetIndexOf(w);
    const reachOf = new Map(); // defender id -> outer engagement radius

    // Allies defend each other, so each nation's list includes its allies' defenses.
    // Built once per nation, not per missile.
    const defForTarget = new Map();
    const defendersFor = (slot) => {
        if (slot == null) return null;
        if (defForTarget.has(slot)) return defForTarget.get(slot);
        const own = defBySlot.get(slot);
        const allies = alliedSlots(w, slot);
        let arr = own || null;
        if (allies.length) {
            const merged = own ? own.slice() : [];
            for (const a of allies) {
                const ad = defBySlot.get(a);
                if (ad) merged.push(...ad);
            }
            arr = merged.length ? merged : null;
        }
        defForTarget.set(slot, arr);
        return arr;
    };

    for (const p of w.projectiles) {
        // Air-to-air missiles chase their jet and can't be shot down.
        if (p.homing) {
            advanceHoming(w, p, dt, idx);
            continue;
        }
        p.travelled += (p.speed ?? MISSILE_SPEED) * dt;
        p.progress = Math.min(1, p.travelled / (p.dist || 1));
        const pos = trackPoint(p, p.progress);
        p.lng = pos[0];
        p.lat = pos[1];
        // MIRVs descend from their release altitude; whole missiles fly the sine arc.
        p.altNorm = p.altStart != null ? p.altStart * (1 - p.progress) : Math.sin(p.progress * Math.PI);
        if (WARHEADS[p.warhead]?.mirv && !p.sub && !p._dead && p.progress >= MIRV_SPLIT_AT) {
            mirvSplit(w, p, idx);
            p._dead = true;
            continue;
        }
        // Defenses only fire at missiles aimed at their own nation or an ally.
        const inboundSlot = findTarget(w, p.targetId, idx)?.slot;
        const defenders = defendersFor(inboundSlot);
        if (defenders)
            for (const d of defenders) {
                const ddef = UNITS[d.type];
                // Fighters kill what flies in the air column — not ballistic reentry
                // vehicles screaming down from space. BMD stays with ground/sea defenses.
                if (ddef.airSpeed && UNITS[p.type]?.ballistic) continue;
                // Each type of defense fires once per missile, so two of the same don't waste shots.
                // Guns (C-RAM) are the exception and keep firing every reload.
                const isGun = !!ddef.gun;
                const triedTypes = p.triedTypes || (p.triedTypes = []);
                if (d.slot === p.slot || d.cooldown > 0 || !airborne(d)) continue;
                if (!isGun && (p.tried.includes(d.id) || triedTypes.includes(d.type))) continue;
                // Fire only between defenseMinRange and defenseRange. THAAD can't hit
                // anything too close.
                let reach = reachOf.get(d.id);
                if (reach === undefined) reachOf.set(d.id, (reach = defenseRange(w, d)));
                const dToTarget = haversine(d.lng, d.lat, p.lng, p.lat);
                if (dToTarget <= reach && dToTarget >= defenseMinRange(w, d)) {
                    if (!isGun) {
                        p.tried.push(d.id);
                        triedTypes.push(d.type);
                    }
                    d.cooldown = ddef.reload || DEFAULT_RELOAD;
                    // Hypersonic missiles lower the hit chance, but never below a small floor
                    // based on INTERCEPT_CAP, so they can always be stopped.
                    const baseProb = Math.min(INTERCEPT_CAP, ddef.intercept);
                    const evadeFloor = baseProb * (1 - INTERCEPT_CAP);
                    const hitProb = Math.max(evadeFloor, baseProb - (p.evasion ?? 0));
                    w.interceptors.push({
                        id: nextId(w, "i"),
                        slot: d.slot,
                        srcType: d.type, // firing battery type — drives the sky sprite variant
                        beam: ddef.beam || undefined, // directed-energy: burns in place, no round flies
                        targetId: p.id,
                        hitProb,
                        speed: INTERCEPTOR_SPEED,
                        altNorm: 0,
                        launchDist: Math.max(1, dToTarget),
                        fromLng: d.lng,
                        fromLat: d.lat,
                        lng: d.lng,
                        lat: d.lat,
                        toLng: p.lng,
                        toLat: p.lat,
                    });
                }
            }
        if (!p._dead && p.progress >= 1) {
            resolveHit(w, p, idx);
            p._dead = true;
        }
    }
}

// Phase 4: fallout clouds drift and hurt everything under them, friend or foe.
// A city killed by fallout gets the same destroy event as a direct hit.
export function stepFallout(w, dt) {
    if (w.effects && w.effects.length) {
        for (const fx of w.effects) {
            if (fx.type !== "fallout") continue;
            fx.age += dt;
            const driftKm = FALLOUT.driftKmPerSec * dt;
            // Cloud drifts on a compass bearing; offsetKmPolar takes math angle
            // (east = 0, CCW) so convert with `PI/2 - compassRad`.
            const brng = Math.PI / 2 - (FALLOUT.driftHeadingDeg * Math.PI) / 180;
            const drifted = offsetKmPolar({lng: fx.lng, lat: fx.lat}, driftKm, brng);
            fx.lng = drifted.lng;
            fx.lat = drifted.lat;
            const intensity = falloutIntensity(fx.age);
            if (intensity <= 0) continue;
            const rate = FALLOUT.dmgPerSec * intensity * dt;
            for (const c of w.cities) {
                if (!c.alive) continue;
                // Cheap reject before the trig: the whole world is scanned per cloud,
                // and almost everything is nowhere near it.
                if (!withinKm(fx.lng, fx.lat, c.lng, c.lat, fx.radiusKm)) continue;
                const prox = falloutProximity(haversine(fx.lng, fx.lat, c.lng, c.lat), fx.radiusKm);
                if (prox <= 0) continue;
                c.hp -= rate * prox;
                if (c.hp <= 0) {
                    c.hp = 0;
                    c.alive = false;
                    w.events.push({
                        id: nextId(w, "e"),
                        t: w.time,
                        type: "destroy",
                        kind: "city",
                        cityId: c.id,
                        lng: c.lng,
                        lat: c.lat,
                        slot: fx.slot,
                        fallout: 1,
                    });
                }
            }
            for (const u of w.units) {
                // The bunker is sealed against fallout too — a direct thermonuclear
                // hit or ground capture are the only ways to breach it.
                if (u.hp <= 0 || u.type === "bunker") continue;
                if (!withinKm(fx.lng, fx.lat, u.lng, u.lat, fx.radiusKm)) continue;
                const prox = falloutProximity(haversine(fx.lng, fx.lat, u.lng, u.lat), fx.radiusKm);
                if (prox > 0) u.hp -= rate * prox;
            }
        }
        w.effects = w.effects.filter((fx) => fx.type !== "fallout" || fx.age < FALLOUT.lifeSec);
    }
}

// Phase 5: about 4 times a second, radars spot missiles, and a spotted missile stays spotted.
// The target nation gets a warning the first time it sees one aimed at it.
export function stepSensors(w, dt) {
    w._det = (w._det || 0) + dt;
    if (w._det >= 0.25) {
        w._det = 0;
        // Only nations with units have sensors, so the rest are skipped.
        const slotsWithUnits = new Set();
        for (const u of w.units) if (u.hp > 0) slotsWithUnits.add(u.slot);
        const sensors = {};
        for (const n of w.nations) if (n.alive && slotsWithUnits.has(n.slot)) sensors[n.slot] = sensorsOf(w, n.slot);
        // Allies share radar, so a missile one ally sees, all of them see.
        const shared = {};
        for (const slot in sensors) {
            const allies = alliedSlots(w, +slot);
            if (!allies.length) {
                shared[slot] = sensors[slot];
                continue;
            }
            const list = sensors[slot].slice();
            for (const a of allies) if (sensors[a]?.length) list.push(...sensors[a]);
            shared[slot] = list;
        }
        const idx = targetIndexOf(w);
        for (const p of w.projectiles) {
            if (p._dead) continue;
            if (!p.seenBy) p.seenBy = []; // legacy saves omit the track list
            const tgtSlot = findTarget(w, p.targetId, idx)?.slot;
            for (const n of w.nations) {
                if (!n.alive || p.seenBy.includes(n.slot) || !shared[n.slot]?.length) continue;
                if (!sensorsCover(shared[n.slot], p.lng, p.lat)) continue;
                p.seenBy.push(n.slot);
                if (n.slot === tgtSlot)
                    w.events.push({
                        id: nextId(w, "e"),
                        t: w.time,
                        type: "detected",
                        slot: n.slot,
                        lng: p.lng,
                        lat: p.lat,
                    });
            }
        }
    }
}

// Phase 6: interceptors steer ahead of their target and roll to hit once close enough.
export function stepInterceptors(w, dt) {
    // Built once per tick, since searching per interceptor is slow in big salvos.
    const projById = new Map();
    for (const p of w.projectiles) projById.set(p.id, p);
    const emitIntercept = (tgt, it) =>
        w.events.push({
            id: nextId(w, "e"),
            t: w.time,
            type: "intercept",
            lng: tgt.lng,
            lat: tgt.lat,
            alt: tgt.altNorm ?? 0,
            byLng: it.fromLng,
            byLat: it.fromLat,
        });
    const emitMiss = (lng, lat, alt) => w.events.push({id: nextId(w, "e"), t: w.time, type: "miss", lng, lat, alt});
    for (const it of w.interceptors) {
        const live = projById.get(it.targetId);
        const tgt = live && !live._dead ? live : null;
        if (!tgt) {
            it._dead = true;
            continue;
        }
        // A laser holds on the target for LASER_DWELL_SEC, then rolls to hit. Nothing flies.
        if (it.beam) {
            it.toLng = tgt.lng;
            it.toLat = tgt.lat;
            it.tgtAlt = tgt.altNorm ?? 0;
            it.dwell = (it.dwell ?? LASER_DWELL_SEC) - dt;
            if (it.dwell <= 0) {
                it._dead = true;
                if (rand(w) < (it.hitProb ?? DEFAULT_HIT_PROB)) {
                    tgt._dead = true;
                    emitIntercept(tgt, it);
                } else emitMiss(tgt.lng, tgt.lat, tgt.altNorm ?? 0);
            }
            continue;
        }
        // Aim where the target will be. The hit check still uses the real distance.
        const aim = leadInterceptPoint(it, tgt);
        it.toLng = aim[0];
        it.toLat = aim[1];
        const dist = haversine(it.lng, it.lat, tgt.lng, tgt.lat);
        const stepKm = it.speed * dt;
        it.altNorm = (tgt.altNorm ?? 0) * clamp01(1 - dist / (it.launchDist || 1));
        // Tracks the distance to tell when the interceptor has passed its closest point.
        const receding = it.prevDist != null && dist > it.prevDist;
        it.prevDist = dist;
        if (dist <= Math.max(INTERCEPT_KILL_RADIUS_KM, stepKm)) {
            it._dead = true;
            if (rand(w) < (it.hitProb ?? DEFAULT_HIT_PROB)) {
                tgt._dead = true;
                emitIntercept(tgt, it);
            } else emitMiss(it.lng, it.lat, it.altNorm ?? 0);
        } else if (receding) {
            // It passed without getting close enough, so it misses instead of turning back.
            it._dead = true;
            emitMiss(it.lng, it.lat, it.altNorm ?? 0);
        } else {
            // Remember the pre-move fix so the sky renderer can face the nose along
            // the round's real direction of travel instead of a stale aim point.
            it.pLng = it.lng;
            it.pLat = it.lat;
            // Without this, an interceptor near the ±180 line flies the long way around the world
            // and jumps tens of degrees in one tick.
            const aimLng = unwrapLng(aim[0], it.lng);
            const aimDist = haversine(it.lng, it.lat, aimLng, aim[1]) || 1;
            const f = Math.min(1, stepKm / aimDist);
            it.lng += (aimLng - it.lng) * f;
            it.lat += (aim[1] - it.lat) * f;
            // Keep the stored longitude canonical for saves/snapshots and the
            // renderer's own unwrap chains.
            if (it.lng > 180) it.lng -= 360;
            else if (it.lng < -180) it.lng += 360;
        }
    }
}

// Phase 7: end-of-tick cleanup — reconcile leadership losses, then prune
// every dead interceptor/projectile/unit and cap the event log.
export function stepEventPrune(w) {
    // Turn any leaders killed this tick into permanent losses BEFORE the prune,
    // while a downed ferry (hp 0) still carries its cargo to be accounted for.
    reconcileLeadership(w);

    // Only rebuild a list when something in it died, since most ticks have no deaths.
    if (w.interceptors.some((it) => it._dead)) w.interceptors = w.interceptors.filter((it) => !it._dead);
    if (w.projectiles.some((p) => p._dead)) w.projectiles = w.projectiles.filter((p) => !p._dead);
    if (w.units.some((u) => u.hp <= 0)) w.units = w.units.filter((u) => u.hp > 0);
    if (w.events.length > 60) w.events.splice(0, w.events.length - 60);
}

// Phase 8: online games run until one nation is left or holds enough of the world's people.
// Solo games also end the moment the player is knocked out.
export function stepVictory(w) {
    // One pass over cities, since checking per nation takes about 570,000 steps a tick.
    const slotsAlive = new Set();
    const popBySlot = new Map();
    let totPop = 0;
    for (const c of w.cities) {
        if (!c.alive) continue;
        slotsAlive.add(c.slot);
        const p = c.pop || 0;
        totPop += p;
        if (p) popBySlot.set(c.slot, (popBySlot.get(c.slot) || 0) + p);
    }
    // A nation with no living city is out. GameView reads this flag to switch the
    // player to watching.
    for (const n of w.nations) if (n.alive && !slotsAlive.has(n.slot)) n.alive = false;

    // Neutrals never block a win, but their people count toward the population share,
    // so capturing them helps.
    const aliveActive = w.nations.filter((n) => n.alive && n.active !== false);
    const dominationFrac = w.rules?.dominationPopFrac ?? DIPLOMACY.dominationPopFrac;

    if (w.meta?.mode === "online") {
        // Online, one player losing doesn't end the match. Whichever nation wins,
        // human or AI, is the winner.
        let over = false,
            winnerSlot = null;
        if (aliveActive.length <= 1) {
            over = true;
            winnerSlot = aliveActive[0]?.slot ?? null;
        } else if (totPop > 0) {
            const dom = aliveActive.find((n) => (popBySlot.get(n.slot) || 0) / totPop >= dominationFrac);
            if (dom) {
                over = true;
                winnerSlot = dom.slot;
            }
        }
        if (over) {
            w.over = true;
            w.winnerSlot = winnerSlot;
            w.paused = true;
        }
        return;
    }

    // Solo, the player losing all cities ends the game at once.
    const me = nationOf(w, w.mySlot);
    if (!me || !me.alive) {
        w.over = true;
        w.winnerSlot = null;
        w.paused = true;
        return;
    }
    const myPop = popBySlot.get(w.mySlot) || 0;
    const dominant = totPop > 0 && myPop / totPop >= dominationFrac;
    if (aliveActive.length <= 1 || dominant) {
        w.over = true;
        w.winnerSlot = me.slot;
        w.paused = true;
    }
}
