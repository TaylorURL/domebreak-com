// Each war's state for one side, worked out each think without randomness: opening, prosecute, stall,
// losing, routed or collapsed. The state sets the war goal and when to ask for peace.
import {DIPLOMACY} from "../../../constants/games/GameConstants.js";
import {ensureDiplo, damageRatio} from "./DiplomacyLedger.js";
import {WAR_STATE, POSTURE} from "../../../constants/ai/AITuningConstants.js";

// Tracks the strength trend and the rate of city losses. The loss rate uses a fixed time window, so one
// lost city between two quick thinks doesn't flip a winning war to "losing".
export function updateTrends(frame) {
    const d = frame.diplo;
    if (d.power != null) {
        d.trend = WAR_STATE.trendAlpha * (frame.me.power - d.power) + (1 - WAR_STATE.trendAlpha) * (d.trend || 0);
    }
    d.power = frame.me.power;
    d.at = frame.time;
    if (d.winT0 == null || frame.time - d.winT0 >= WAR_STATE.lossWindowSec) {
        if (d.winT0 != null) {
            const mins = Math.max(0.75, (frame.time - d.winT0) / 60);
            d.cityRate = (d.winCities - frame.me.cities.length) / mins; // cities LOST per game-minute
        }
        d.winT0 = frame.time;
        d.winCities = frame.me.cities.length;
    }
}

// The state of each war, also saved to n.diplo.warState. Checks run worst first, so a nation near
// surrender reads "routed" in every war, even ones it is winning.
export function deriveWarStates(frame) {
    const d = ensureDiplo(frame.n);
    const states = {};
    for (const front of frame.fronts) {
        const foe = front.foe;
        const p = frame.world.profiles[foe];
        const ratio = damageRatio(frame.n, foe);
        const frac = frame.me.frac;
        let state;
        if (frac < DIPLOMACY.surrenderThreshold) {
            state = "collapsed";
        } else if (
            frac < DIPLOMACY.surrenderThreshold + WAR_STATE.routedFracMargin ||
            frame.me.leadPct <= WAR_STATE.routedLeadPct
        ) {
            state = "routed";
        } else if (
            (ratio > WAR_STATE.losingDamageRatio && (d.trend || 0) < 0) ||
            (d.cityRate || 0) > WAR_STATE.cityLossPerMinLosing
        ) {
            state = "losing";
        } else if (front.age < DIPLOMACY.minWarSec) {
            state = "opening";
        } else if (
            front.age > WAR_STATE.stallAfterSec &&
            ratio >= WAR_STATE.winningDamageRatio &&
            ratio <= WAR_STATE.losingDamageRatio &&
            Math.abs(d.cityRate || 0) < 0.05 &&
            (!p || p.frac > 0.7)
        ) {
            state = "stall";
        } else {
            state = "prosecute";
        }
        states[foe] = state;
        d.warState[foe] = state;
    }
    // Drop stale entries for wars that have ended.
    for (const s in d.warState) if (!(s in states)) delete d.warState[s];
    return states;
}

// Is this nation one shot from a decapitation kill on `foe`? Peace logic never
// sues (or accepts) while the throat is bared.
export function nearDecapKill(frame, foe) {
    const p = frame.world.profiles[foe];
    return (
        !!p &&
        p.lead.pct < POSTURE.decapLeadPct &&
        frame.me.units.filter((u) =>
            ["silo", "sub-ssbn", "orbitalstrike", "hypersonicbty", "launcher"].includes(u.type),
        ).length >= POSTURE.decapStrikeMin
    );
}
