// How AI nations propose, accept and break alliances. proposeAlliance in WarResolution.js calls in here,
// so this file must never import WarResolution.js.
import {DIPLOMACY} from "../../../constants/games/GameConstants.js";
import {haversine} from "../../../utils/geo/GeodesicUtility.js";
import {nationOf} from "../../worlds/WorldState.js";
import {ensurePersonality} from "../personalities/Personality.js";
import {ensureDiplo, rel} from "./DiplomacyLedger.js";
import {capPositions, nationPower} from "../perception/Perception.js";
import {survivingFrac} from "../perception/PerceptionStats.js";
import {ALLIANCE} from "../../../constants/ai/AITuningConstants.js";
import {allyCount, sharesEnemy} from "../../diplomacy/Relations.js";

// Nations worth asking, as [slot, weight] pairs. diplomacyActions picks at most one at random, so a
// higher weight means more likely, not first.
export function allianceCandidates(w, frame, posture, personality) {
    const n = frame.n;
    if (personality.loyalty < ALLIANCE.proposeLoyaltyMin) return [];
    if (allyCount(n) >= DIPLOMACY.maxAllies) return [];
    // Turtles and holders build pacts; a counterweight need overrides posture.
    const needCounterweight = frame.world.strengthRatio < ALLIANCE.counterweightRatio;
    if (!needCounterweight && posture.mode !== "turtle" && posture.mode !== "hold") return [];
    const caps = capPositions(w);
    const capA = caps[n.slot];
    if (!capA) return [];
    const d = ensureDiplo(n);
    const out = [];
    for (const m of [...frame.world.rivals]) {
        const capB = caps[m.slot];
        if (!capB || haversine(capA.lng, capA.lat, capB.lng, capB.lat) > DIPLOMACY.allyRangeKm) continue;
        if (rel(n, m.slot).backstabs > 0) continue; // burned once — never again
        if (frame.time - (d.askAlly?.[m.slot] ?? -1e9) < DIPLOMACY.playerAllianceCooldownSec) continue;
        if (!m.isAi) {
            if (w.time < (w.rules?.playerGraceSec ?? DIPLOMACY.playerGraceSec)) continue;
            if (w.time - (n._allianceToPlayerAt ?? -1e9) < DIPLOMACY.playerAllianceCooldownSec) continue;
        }
        const shared = sharesEnemy(n, m);
        if (!shared && !needCounterweight) continue;
        const weight = (1 + (shared ? DIPLOMACY.allySharedEnemyW : 0)) * Math.max(0.2, m.gdp || 0.1);
        out.push([m.slot, weight]);
    }
    return out;
}

// Whether this AI accepts an alliance from `from`. A shared enemy or an equal partner helps; any past
// backstab is a firm no.
export function evaluateAllianceOffer(w, ai, from) {
    const nAi = nationOf(w, ai),
        nFrom = nationOf(w, from);
    if (!nAi || !nFrom) return false;
    if (allyCount(nAi) >= DIPLOMACY.maxAllies) return false;
    if (rel(nAi, from).backstabs > 0) return false;
    if (sharesEnemy(nAi, nFrom)) return true;
    if (survivingFrac(w, from) >= survivingFrac(w, ai)) return true;
    const personality = ensurePersonality(w, nAi);
    return personality.loyalty > ALLIANCE.acceptLoyaltyLean && rel(nAi, from).honored > 0;
}

// An ally to drop now, or null: one that sat out this nation's wars, or for disloyal nations one far
// weaker. Breaking off to attack an ally is in Betrayal.js.
export function allyToBreak(w, frame, personality, unitsBySlot) {
    const n = frame.n;
    const d = ensureDiplo(n);
    for (const ally of frame.world.allies) {
        // While this nation fights, an ally at peace with all its enemies collects strikes.
        if (frame.world.atWar) {
            const helping = frame.world.enemies.some((e) => ally.relations[e.slot] === "war");
            if (!helping) {
                const strikes = ((d.freeload ??= {})[ally.slot] ?? 0) + 1;
                d.freeload[ally.slot] = strikes;
                // Strikes accrue once per diplomacy pass while a war runs; the
                // threshold is in war-passes, not wars, so a long abandonment ends it.
                if (strikes >= ALLIANCE.freeloaderWars * 10) return ally.slot;
            } else if (d.freeload?.[ally.slot]) {
                d.freeload[ally.slot] = 0;
            }
        }
        if (personality.loyalty < ALLIANCE.breakLoyaltyMax) {
            // Raw national power, not bloc power — a mutual pact puts both
            // partners in each other's bloc, which would pin the ratio at 1.
            const mine = nationPower(w, n, unitsBySlot);
            const theirs = nationPower(w, ally, unitsBySlot);
            if (mine / Math.max(0.1, theirs) > ALLIANCE.breakStrengthFlip) return ally.slot;
        }
    }
    return null;
}
