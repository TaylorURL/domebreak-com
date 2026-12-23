// step() runs one tick by calling the phases in WorldTickPhases.js and the AI in order.
import {evacTick} from "../leadership/Leadership.js";
import {updateStability} from "../stability/Stability.js";
import {captureTick} from "../territory/Occupation.js";
import {aiTick} from "../ai/AITick.js";
import {decapitationTick, warTick} from "../diplomacy/WarResolution.js";
import {
    growCities,
    healCities,
    populationTrendOf,
    stepCombat,
    stepEconomy,
    stepEventPrune,
    stepFallout,
    stepInterceptors,
    stepMovement,
    stepSensors,
    stepVictory,
} from "./WorldTickPhases.js";

export {growCities, healCities, populationTrendOf};

// With `predict`, an online client only moves things smoothly between the match host's snapshots.
// Running the rest locally would fight the next snapshot and make production stutter.
export function step(w, dt, predict = false) {
    if (w.over || dt <= 0) return w;
    w.time += dt;

    // Online, the economy comes from the host's snapshots.
    if (!predict) stepEconomy(w, dt);
    stepMovement(w, dt);
    stepCombat(w, dt);
    stepFallout(w, dt);
    stepSensors(w, dt);
    stepInterceptors(w, dt);
    stepEventPrune(w);

    // Everything below comes from the host's snapshots when online.
    if (predict) return w;

    aiTick(w, dt);
    // Choosing which ferries to launch runs 4 times a second, since it is too slow
    // for every tick. The planes themselves still fly every tick.
    w._evacT = (w._evacT || 0) + dt;
    if (w._evacT >= 0.25) {
        w._evacT = 0;
        evacTick(w);
    }
    // Order matters: captures, then surrenders, then leader losses, then healing and growth,
    // so captured and ceded cities count for their new owners in this same tick.
    captureTick(w, dt);
    warTick(w);
    decapitationTick(w);
    healCities(w, dt);
    growCities(w, dt);
    // Last, so it reads this tick's population, wars and leaders.
    updateStability(w, dt);

    stepVictory(w);
    return w;
}
