// A nation's stance this think (turtle, hold, press, blitz or decap) and an aggression number, worked
// out fresh each think. Decap means an enemy's leaders are weak and within reach.
import {POSTURE} from "../../../constants/ai/AITuningConstants.js";

// Strategic launch platforms that make a decapitation credible.
const STRIKE_TYPES = ["silo", "sub-ssbn", "orbitalstrike", "hypersonicbty", "launcher"];

export function assessPosture(frame, personality) {
    const ratio = frame.world.strengthRatio;
    const aggression = Math.min(1, personality.aggression * (0.6 + 0.6 * Math.min(1.5, ratio)));

    // Decap needs an enemy with weak leaders and enough strike weapons of this nation's own.
    if (frame.world.atWar && personality.decapFocus > 0.35) {
        const strikers = frame.me.units.filter((u) => STRIKE_TYPES.includes(u.type)).length;
        if (strikers >= POSTURE.decapStrikeMin) {
            for (const e of frame.world.enemies) {
                const p = frame.world.profiles[e.slot];
                if (p && p.lead.pct < POSTURE.decapLeadPct && (p.lead.exposed || p.lead.bunker)) {
                    return {mode: "decap", aggression: Math.max(aggression, 0.7), decapFoe: e.slot};
                }
            }
        }
    }

    if (ratio < POSTURE.turtleRatio) return {mode: "turtle", aggression: aggression * 0.5};
    if (frame.world.atWar) {
        if (ratio >= POSTURE.blitzRatio && aggression > 0.5) return {mode: "blitz", aggression};
        return {mode: "press", aggression};
    }
    // Peace: ambitious nations posture forward (pre-position offense, stock
    // magazines); everyone else holds.
    if (personality.aggression > POSTURE.pressAggression && ratio >= 1) return {mode: "press", aggression};
    return {mode: "hold", aggression};
}
