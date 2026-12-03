// When an AI asks for peace and how it answers an offer. offerPeace in WarResolution.js calls
// evaluatePeaceOffer, so this file must never import WarResolution.js.
import {DIPLOMACY} from "../../../constants/games/GameConstants.js";
import {nationOf} from "../../worlds/WorldState.js";
import {ensurePersonality} from "../personalities/Personality.js";
import {damageRatio, ensureDiplo, rel} from "./DiplomacyLedger.js";
import {nearDecapKill} from "./WarLifecycle.js";
import {PEACE, POSTURE} from "../../../constants/ai/AITuningConstants.js";
import {survivingFrac} from "../perception/PerceptionStats.js";
import {leadershipPct} from "../../leadership/Leadership.js";

// Sue-for-peace retry interval by state, stretched by patience.
function cadence(state, patience) {
    const base =
        state === "routed" ? PEACE.routedRetrySec : state === "losing" ? PEACE.losingRetrySec : PEACE.stallRetrySec;
    return base * (0.6 + 0.8 * patience);
}

// The enemies to offer peace to now; the orders layer sends the offers. A nation losing one war also
// tries to end its other one.
export function foesToSue(w, frame, warStates, personality) {
    const d = ensureDiplo(frame.n);
    const anyBad = Object.values(warStates).some((s) => s === "losing" || s === "routed");
    const out = [];
    for (const front of frame.fronts) {
        const foe = front.foe;
        let state = warStates[foe];
        if (state === "opening" || state === "collapsed") continue;
        // Two-front relief: with one war collapsing, treat a merely-holding
        // second front as a stall worth exiting.
        if (state === "prosecute") {
            if (!(anyBad && frame.fronts.length >= 2)) continue;
            state = "stall";
        }
        if (front.age <= DIPLOMACY.minWarSec) continue;
        if (nearDecapKill(frame, foe)) continue; // never sue near a kill
        if (frame.time - (d.suing[foe] ?? -1e9) < cadence(state, personality.patience)) continue;
        if (rel(frame.n, foe).declinedWar >= PEACE.maxDeclinesPerWar && state !== "routed") continue;
        const target = nationOf(w, foe);
        if (
            target &&
            !target.isAi &&
            frame.time - (frame.n._peaceToPlayerAt ?? -1e9) < DIPLOMACY.playerPeaceCooldownSec
        )
            continue;
        out.push(foe);
    }
    return out;
}

// Whether this AI accepts peace from `from` now. It reads only saved state, so it needs no
// PerceptionFrame.
export function evaluatePeaceOffer(w, ai, from) {
    const n = nationOf(w, ai);
    const offerer = nationOf(w, from);
    if (!n) return true;
    const personality = ensurePersonality(w, n);
    const d = ensureDiplo(n);
    const state = d.warState[from] || null;
    const age = w.time - (n._warStart?.[from] ?? 0);
    const ratio = damageRatio(n, from);
    const myFrac = survivingFrac(w, ai),
        theirFrac = survivingFrac(w, from);

    // Never let a foe buy its way out from under a decapitation kill.
    if (offerer && leadershipPct(offerer) < POSTURE.decapLeadPct && personality.decapFocus > 0.5 && ratio < 1)
        return false;

    // Accept when losing, taking heavy damage, or impatient.
    if (state === "losing" || state === "routed" || state === "collapsed") return true;
    if (ratio > PEACE.acceptDamageRatio && age > DIPLOMACY.minWarSec) return true;
    if ((d.trend || 0) < 0 && age > DIPLOMACY.minWarSec * 1.5) return true;
    if (personality.patience < 0.3 && age > DIPLOMACY.minWarSec * PEACE.impatienceAgeMult) return true;
    // Accept when the offerer is allied with another enemy this nation is fighting.
    if (offerer) {
        for (const s in offerer.relations) {
            if (offerer.relations[s] === "ally" && n.relations[s] === "war") return true;
        }
    }

    // Refuse when ahead early in the war, or when the offerer refused peace before.
    if ((state === "opening" || state === "prosecute" || age <= DIPLOMACY.minWarSec) && ratio < PEACE.refuseDamageRatio)
        return false;
    if (rel(n, from).declinedWar > PEACE.maxDeclinesPerWar) return false;
    // A vindictive nation that is actually landing blows refuses to let the
    // foe off; a phony war with no damage exchanged still settles.
    if (personality.vindictiveness > PEACE.vindictiveMin && ratio < 1.2 && rel(n, from).dealt > 0) return false;

    // Otherwise accept, unless this nation is clearly winning.
    return myFrac <= theirFrac || ratio >= 0.9;
}
