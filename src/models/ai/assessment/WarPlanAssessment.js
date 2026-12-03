// Gives each war a goal and the target types it means for the fires solver. A war turning bad switches
// the goal to hitting the enemy's launchers.
import {CAPTURE} from "../../../constants/games/GameConstants.js";
import {POSTURE} from "../../../constants/ai/AITuningConstants.js";

// Target-category priority per goal (BATTLE_PLAN.targetCategories ids).
const GOAL_TARGETS = {
    attritional: ["strike", "airdef", "sensors", "airbases"],
    decap: ["command", "sensors", "airdef"],
    cityStrike: ["city", "strike"],
    capture: ["ground", "airdef", "airbases"],
};

export function assessWarPlans(frame, posture, personality) {
    const plans = {};
    for (const front of frame.fronts) {
        const foe = front.foe;
        const p = frame.world.profiles[foe];
        const state = frame.diplo.warState[foe] || "opening";
        let goal = "attritional";
        if (state === "losing" || state === "routed") {
            goal = "attritional"; // survival first — grind their shooters
        } else if (posture.mode === "decap" && posture.decapFoe === foe) {
            goal = "decap";
        } else if (p && p.lead.pct < POSTURE.decapLeadPct && personality.decapFocus > 0.5) {
            goal = "decap";
        } else if (
            p &&
            frame.me.units.filter((u) => u.type === "infantry" || u.type === "tank").length >=
                Math.max(3, p.ground.count) &&
            front.distKm < CAPTURE.holdKm * 40
        ) {
            goal = "capture"; // ground superiority on a reachable front
        } else if (posture.mode === "blitz" || (personality.aggression > 0.6 && p && p.defense.count <= 2)) {
            goal = "cityStrike"; // soft air defense invites counter-value
        }
        // Once the enemy has only a few launchers left and this nation isn't losing, move on to cities,
        // so a decided war still ends.
        if (goal === "attritional" && p && state !== "losing" && state !== "routed") {
            const wonCounterforce = p.arsenal.strike <= 2 && (state === "prosecute" || state === "stall");
            if (wonCounterforce) goal = "cityStrike";
        }
        const phase = front.age < 60 ? "opening" : p && p.frac < 0.55 ? "closing" : "rolling";
        plans[foe] = {foe, goal, targets: GOAL_TARGETS[goal], phase, state};
    }
    return plans;
}
