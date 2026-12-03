// Stability (0 to 100) moves each tick toward 100 minus all penalties. It is shown in the HUD;
// a low value has no effect of its own on the game.
import {STABILITY} from "../../constants/games/GameConstants.js";
import {nationOf} from "../worlds/WorldState.js";
import {netIncomeFromAgg, netIncomeOf, populationOf, slotEconomyAggregates} from "../worlds/WorldQueries.js";
import {clamp, clamp01} from "../../utils/math/MathUtility.js";
import {warCount} from "../diplomacy/Relations.js";

// Counts dead cities too, so bombing and lost cities show up as population loss.
// A city with no pop0 counts its current population.
function basePopOf(w, slot) {
    let p = 0;
    for (const c of w.cities) if (c.slot === slot) p += c.pop0 ?? c.pop ?? 0;
    return p;
}

// stabilityTarget just adds these up, so the HUD list always matches the real target.
// The tick passes precomputed `eco` numbers; the HUD leaves it out.
function stabilityFactors(w, n, eco) {
    const f = [];
    // Population loss (captures depopulation AND cities/territory lost to war).
    const base = eco ? eco.basePop : basePopOf(w, n.slot);
    if (base > 0) {
        const lostFrac = clamp01(1 - (eco ? eco.pop : populationOf(w, n.slot)) / base);
        if (lostFrac > 0)
            f.push({
                key: "pop",
                label: "Population Lost",
                penalty: lostFrac * STABILITY.wPopLoss,
                detail: `${Math.round(lostFrac * 100)}% of citizens gone`,
            });
    }
    // Too many simultaneous wars (the first freeWars are "normal").
    const wars = warCount(n);
    if (wars - STABILITY.freeWars > 0)
        f.push({
            key: "war",
            label: "Too Many Wars",
            penalty: (wars - STABILITY.freeWars) * STABILITY.wPerWar,
            detail: `${wars} active fronts`,
        });
    // Leadership killed (heavy) and the softer cost of keeping leaders bunkered.
    const total = n.lead?.total || 0;
    if (total > 0) {
        if ((n.lead.lost || 0) > 0)
            f.push({
                key: "lead",
                label: "Leadership Killed",
                penalty: (n.lead.lost / total) * STABILITY.wLeadLoss,
                detail: `${n.lead.lost} of ${total} lost`,
            });
        if ((n.lead.sheltered || 0) > 0)
            f.push({
                key: "bunker",
                label: "Leadership Bunkered",
                penalty: (n.lead.sheltered / total) * STABILITY.wBunkered,
                detail: `${n.lead.sheltered} sheltered, not governing`,
            });
    }
    // Running a points deficit.
    if ((eco ? eco.netIncome : netIncomeOf(w, n.slot)) < 0)
        f.push({
            key: "deficit",
            label: "Points Deficit",
            penalty: STABILITY.wDeficit,
            detail: "spending outpaces income",
        });
    // Each lost war fades to zero over defeatSec, and they add up. WarResolution.js
    // records `defeatPenalties` on the loser.
    if (n.defeatPenalties?.length) {
        let sum = 0;
        for (const p of n.defeatPenalties) {
            const frac = 1 - (w.time - p.t0) / STABILITY.defeatSec;
            if (frac > 0) sum += STABILITY.wDefeat * frac;
        }
        if (sum > 0)
            f.push({
                key: "defeat",
                label: "Recent Defeat",
                penalty: sum,
                detail:
                    n.defeatPenalties.length > 1
                        ? `${n.defeatPenalties.length} wars lost`
                        : "morale after losing a war",
            });
    }
    return f;
}

// The stability a nation is trending toward right now: 100 minus every active
// penalty, clamped to 0..100.
export function stabilityTarget(w, n, eco) {
    let penalty = 0;
    for (const f of stabilityFactors(w, n, eco)) penalty += f.penalty;
    return clamp(100 - penalty, 0, 100);
}

// HUD status for a nation: current % and the live target it is easing toward.
export function stabilityStatus(w, slot) {
    const n = nationOf(w, slot);
    if (!n) return null;
    return {
        pct: Math.round(n.stability ?? 100),
        target: Math.round(stabilityTarget(w, n)),
    };
}

// Penalties are rounded to whole points for display.
export function stabilityBreakdown(w, slot) {
    const n = nationOf(w, slot);
    if (!n) return null;
    return {
        pct: Math.round(n.stability ?? 100),
        target: Math.round(stabilityTarget(w, n)),
        factors: stabilityFactors(w, n).map((f) => ({...f, penalty: Math.round(f.penalty)})),
    };
}

// The population and income numbers come from one pass over the world, because
// working them out per nation was too slow.
export function updateStability(w, dt) {
    if (dt <= 0) return;
    const k = Math.min(1, STABILITY.easePerSec * dt);
    const agg = slotEconomyAggregates(w);
    for (const n of w.nations) {
        if (!n.alive) continue;
        if (n.stability == null) n.stability = 100;
        // Prune fully-decayed defeat penalties so saved state stays small.
        if (n.defeatPenalties?.length) {
            n.defeatPenalties = n.defeatPenalties.filter((p) => w.time - p.t0 < STABILITY.defeatSec);
        }
        const a = agg.get(n.slot);
        const eco = {basePop: a?.basePop ?? 0, pop: a?.pop ?? 0, netIncome: netIncomeFromAgg(n, a)};
        const target = stabilityTarget(w, n, eco);
        n.stability = clamp(n.stability + (target - n.stability) * k, 0, 100);
    }
}
