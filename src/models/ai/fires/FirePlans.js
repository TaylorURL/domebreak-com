// One AI attack plan per war, shaped like the player's so solvePlan in BattlePlan.js can run it. A war
// with a peace offer pending holds fire.
import {UNITS} from "../../../constants/games/GameConstants.js";
import {isAttacker} from "../../units/Unit.js";
import {PEACE, FIRES} from "../../../constants/ai/AITuningConstants.js";

// Goal priority when several wars compete for the same launcher.
const GOAL_RANK = {decap: 0, capture: 1, cityStrike: 2, attritional: 3};

// The nation's attack unit types the solver may use; ground units move on their own instead.
function attackerTypes(frame) {
    const types = new Set();
    for (const u of frame.me.units) {
        const def = UNITS[u.type];
        if (isAttacker(def) && def.targets !== "land") types.add(u.type);
    }
    return [...types];
}

export function buildFirePlans(frame, warPlans) {
    const types = attackerTypes(frame);
    if (!types.length) return [];
    const out = [];
    for (const foe in warPlans) {
        const wp = warPlans[foe];
        // Hold fire while a peace offer is pending, whatever the war state.
        const suedAt = frame.diplo.suing[foe];
        const holdFire = suedAt != null && frame.time - suedAt < PEACE.losingRetrySec;
        out.push({
            foe: +foe,
            goal: wp.goal,
            rank: GOAL_RANK[wp.goal] ?? 9,
            holdFire,
            plan: {
                attackerTypes: types,
                targetTypes: wp.targets,
                engagementKm: FIRES.engagementKm,
                overkill: wp.goal === "decap",
                targetNations: [+foe],
            },
        });
    }
    out.sort((a, b) => a.rank - b.rank);
    return out;
}
