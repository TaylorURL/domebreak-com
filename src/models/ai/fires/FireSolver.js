// Runs AI war plans through solvePlan in BattlePlan.js, higher-priority wars and target types first.
// The orders layer applies the result; ammoWanted feeds the next budget.
import {UNITS} from "../../../constants/games/GameConstants.js";
import {loadedWarhead, solvePlan} from "../../battle-plans/BattlePlan.js";

export function solveFires(w, frame, firePlans) {
    const assignments = new Map(); // unitId -> {targetId, foe, goal}
    const holdFoes = new Set();
    for (const fp of firePlans) {
        if (fp.holdFire) {
            holdFoes.add(fp.foe);
            continue;
        }
        // Each solve skips launchers already taken, so a busy launcher can't claim a target a free one
        // should take.
        for (const category of fp.plan.targetTypes) {
            const plan = {...fp.plan, targetTypes: [category], excludeIds: new Set(assignments.keys())};
            const solved = solvePlan(w, plan, frame.me.slot);
            for (const [uid, tid] of solved.assignments) {
                assignments.set(uid, {targetId: tid, foe: fp.foe, goal: fp.goal});
            }
        }
    }
    // One desired round per assigned warhead-capable attacker, by loaded payload.
    const ammoWanted = {};
    const byId = new Map(frame.me.units.map((u) => [u.id, u]));
    for (const uid of assignments.keys()) {
        const u = byId.get(uid);
        if (!u || !UNITS[u.type].warheads) continue;
        const wh = loadedWarhead(u);
        ammoWanted[wh] = (ammoWanted[wh] || 0) + 1;
    }
    return {assignments, ammoWanted, holdFoes};
}
