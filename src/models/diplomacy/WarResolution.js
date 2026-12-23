// Decides whether cities captured in a war (see Occupation.js) stay taken or go back when it ends.
// A city is occupied when `slot !== owner0`, its owner at match start.
import {DIPLOMACY, STABILITY} from "../../constants/games/GameConstants.js";
import {nationOf, nextId} from "../worlds/WorldState.js";
import {atWar} from "../worlds/WorldQueries.js";
import {formAlliance, makePeace} from "../production/Production.js";
import {countBy} from "../../utils/collections/CollectionUtility.js";
import {evaluatePeaceOffer} from "../ai/diplomacy/Peace.js";
import {evaluateAllianceOffer} from "../ai/diplomacy/Alliance.js";
import {recordAllianceFormed, recordPeaceDeclined, recordWarEnd} from "../ai/diplomacy/DiplomacyLedger.js";
import {allyCount} from "./Relations.js";

// A city's original owner (falls back to the current slot for saves without owner0).
const origin = (c) => c.owner0 ?? c.slot;

// Online, mySlot is a placeholder in the hosted world, so popups would reach the wrong player.
// Online clients build their own prompts from pendingAlliance instead.
const solo = (w) => w.meta?.mode !== "online";

// Old saves may not have these queues.
function ensureWar(w) {
    if (!w.warPopups) w.warPopups = [];
    if (!w.pendingPeace) w.pendingPeace = [];
    if (!w.pendingAlliance) w.pendingAlliance = [];
}

// Cities each slot started with, by owner0. endWar clears the cache on a victory
// so ceded cities count for the new owner.
function startCounts(w) {
    if (w._startOwner) return w._startOwner;
    const m = {};
    for (const [k, v] of countBy(w.cities, origin)) m[k] = v;
    w._startOwner = m;
    return m;
}

// Only cities taken between a and b move: to the winner, or back home on white peace.
// A won city's owner0 becomes the winner so later surrender math counts it right.
function settleTerritory(w, a, b, winner) {
    for (const c of w.cities) {
        if (!c.alive) continue;
        const o = origin(c);
        if (c.slot === o) continue; // homeland, not occupied
        const pair = (o === a && c.slot === b) || (o === b && c.slot === a);
        if (!pair) continue;
        c.slot = winner == null ? o : winner;
        if (winner != null) c.owner0 = winner; // spoils rebaseline to the new owner
        c.capture = null; // cancel any in-progress capture
    }
}

// Stability.js turns this into a fading penalty. Only the time is saved, so
// tuning STABILITY later still applies to old saves.
function applyDefeat(w, slot) {
    const n = nationOf(w, slot);
    if (!n) return;
    (n.defeatPenalties || (n.defeatPenalties = [])).push({t0: w.time});
}

// Enqueue a player-facing popup for a resolution/offer — ONLY when the player is a
// belligerent (AI-vs-AI resolves silently). kind: victory | defeat | whitepeace.
function enqueueOutcome(w, a, b, winner) {
    const me = w.mySlot;
    if (a !== me && b !== me) return;
    const foe = a === me ? b : a;
    const kind = winner == null ? "whitepeace" : winner === me ? "victory" : "defeat";
    w.warPopups.push({id: nextId(w, "e"), kind, foe});
}

function hasOffer(w, from, to) {
    return w.pendingPeace.some((o) => o.from === from && o.to === to);
}

// Drop any pending offer + offer-popup between a and b (their war is settling/settled).
function dropOffers(w, a, b) {
    w.pendingPeace = w.pendingPeace.filter((o) => !((o.from === a && o.to === b) || (o.from === b && o.to === a)));
    w.warPopups = w.warPopups.filter((p) => !(p.kind === "offer" && (p.foe === a || p.foe === b)));
}

// winner null means white peace; otherwise the loser cedes and takes the defeat penalty.
// opts.popup=false skips the popup when the player just chose the outcome.
export function endWar(w, a, b, winner = null, opts = {}) {
    ensureWar(w);
    if (!atWar(w, a, b)) return {error: "Not at war."};
    recordWarEnd(w, a, b, winner); // both sides' diplomatic ledgers remember this war
    makePeace(w, a, b); // clear the war relation + _warStart (no event)
    dropOffers(w, a, b);
    settleTerritory(w, a, b, winner);
    if (winner != null) {
        w._startOwner = null; // owner0 changed on ceded cities — rebuild the baseline cache
        const loser = winner === a ? b : a;
        applyDefeat(w, loser);
        w.events.push({id: nextId(w, "e"), t: w.time, type: "conquest", winner, loser});
    } else {
        w.events.push({id: nextId(w, "e"), t: w.time, type: "peace", a, b});
    }
    if (opts.popup !== false) enqueueOutcome(w, a, b, winner);
    return {ok: true};
}

// The AI's choice lives in ai/diplomacy/Peace.js.
const aiAcceptsPeace = (w, ai, foe) => evaluatePeaceOffer(w, ai, foe);

// An AI answers at once; a human gets a pending offer and, if local, a popup.
export function offerPeace(w, from, to) {
    ensureWar(w);
    if (!atWar(w, from, to)) return {error: "Not at war."};
    const target = nationOf(w, to);
    if (!target) return {error: "No such power."};
    if (!target.isAi) {
        // offered TO a human → ask
        if (hasOffer(w, from, to)) return {ok: true}; // already pending
        const src = nationOf(w, from);
        if (src?.isAi) src._peaceToPlayerAt = w.time; // starts the cooldown checked in diploOfferPeace
        w.pendingPeace.push({from, to, t: w.time});
        if (to === w.mySlot) w.warPopups.push({id: nextId(w, "e"), kind: "offer", foe: from});
        return {ok: true};
    }
    if (aiAcceptsPeace(w, to, from)) return endWar(w, from, to, null);
    if (from === w.mySlot) w.warPopups.push({id: nextId(w, "e"), kind: "refused", foe: to});
    return {ok: false, refused: true};
}

// The local player answers an AI's white-peace offer. accept → White Peace; decline →
// the offer is dropped and the war continues.
export function respondPeace(w, player, foe, accept) {
    ensureWar(w);
    const idx = w.pendingPeace.findIndex((o) => o.from === foe && o.to === player);
    w.pendingPeace = w.pendingPeace.filter((_, i) => i !== idx);
    w.warPopups = w.warPopups.filter((p) => !(p.kind === "offer" && p.foe === foe));
    if (idx < 0 || !accept) {
        if (idx >= 0 && !accept) {
            // declined — extend the AI's cooldown from now
            const src = nationOf(w, foe);
            if (src?.isAi) src._peaceToPlayerAt = w.time;
            recordPeaceDeclined(w, foe, player); // the offerer remembers being refused
        }
        return {ok: true, declined: !accept};
    }
    if (!atWar(w, player, foe)) return {ok: true}; // war already ended elsewhere
    return endWar(w, foe, player, null, {popup: false});
}

// Alliances: proposal / answer flow, mirroring the white-peace one above.

// The AI's choice lives in ai/diplomacy/Alliance.js.
const aiAcceptsAlliance = (w, ai, from) => evaluateAllianceOffer(w, ai, from);

// An AI answers at once; a human gets a pending offer and, if local, a popup.
export function proposeAlliance(w, from, to) {
    ensureWar(w);
    const a = nationOf(w, from),
        b = nationOf(w, to);
    if (!a || !b || from === to) return {error: "Invalid order."};
    if (a.relations[to] === "ally") return {error: "Already allied."};
    if (atWar(w, from, to)) return {error: "You are at war with them."};
    if (allyCount(a) >= DIPLOMACY.maxAllies) return {error: "You already hold the maximum alliances."};
    if (!b.isAi) {
        // proposed TO a human → ask
        if (w.pendingAlliance.some((o) => o.from === from && o.to === to)) return {ok: true};
        if (a.isAi) a._allianceToPlayerAt = w.time; // starts the cooldown checked in diploProposeAlliance
        w.pendingAlliance.push({from, to, t: w.time});
        if (solo(w) && to === w.mySlot) w.warPopups.push({id: nextId(w, "e"), kind: "ally-offer", foe: from});
        return {ok: true};
    }
    if (aiAcceptsAlliance(w, to, from)) {
        const r = formAlliance(w, from, to);
        if (r.ok) {
            recordAllianceFormed(w, from, to);
            if (solo(w) && from === w.mySlot) w.warPopups.push({id: nextId(w, "e"), kind: "ally-formed", foe: to});
        }
        return r;
    }
    if (solo(w) && from === w.mySlot) w.warPopups.push({id: nextId(w, "e"), kind: "ally-refused", foe: to});
    return {ok: false, refused: true};
}

// The local player answers an AI's alliance proposal. accept → the pact forms
// (unless a war has broken out since); decline → the offer is dropped.
export function respondAlliance(w, player, from, accept) {
    ensureWar(w);
    const idx = w.pendingAlliance.findIndex((o) => o.from === from && o.to === player);
    w.pendingAlliance = w.pendingAlliance.filter((_, i) => i !== idx);
    w.warPopups = w.warPopups.filter((p) => !(p.kind === "ally-offer" && p.foe === from));
    if (idx < 0 || !accept) {
        if (idx >= 0 && !accept) {
            // declined — extend the AI's cooldown from now
            const src = nationOf(w, from);
            if (src?.isAi) src._allianceToPlayerAt = w.time;
        }
        return {ok: true, declined: !accept};
    }
    if (atWar(w, player, from)) return {ok: true}; // relations changed since the offer
    const r = formAlliance(w, from, player);
    if (r.ok) recordAllianceFormed(w, from, player);
    return r;
}

// A routed nation turns neutral so stray strikes can't drag it back into war and make
// it surrender again. wipedOut makes the map tint its land darker than a born neutral.
function wipeOut(w, n) {
    if (n.active === false && n.wipedOut) return;
    n.active = false;
    n.wipedOut = true;
}

// A nation below DIPLOMACY.surrenderThreshold of its cities loses every war it's in.
// Only an AI is then wiped out; the victory check expects the player to stay active.
export function warTick(w) {
    ensureWar(w);
    const start = startCounts(w);
    const aliveBy = {};
    for (const c of w.cities) if (c.alive) aliveBy[c.slot] = (aliveBy[c.slot] || 0) + 1;
    for (const n of w.nations) {
        if (!n.alive || n.active === false) continue; // neutrals aren't belligerents — they never surrender
        if ((aliveBy[n.slot] || 0) / (start[n.slot] || 1) >= DIPLOMACY.surrenderThreshold) continue;
        let capitulated = false;
        for (const s in n.relations) {
            if (n.relations[s] !== "war") continue;
            const foe = +s;
            if (!atWar(w, n.slot, foe)) continue; // may have ended earlier this pass
            endWar(w, foe, n.slot, foe); // foe wins, n loses (Defeat)
            capitulated = true;
        }
        if (capitulated && n.isAi) wipeOut(w, n); // routed AI leaves the match as a neutral wreck
    }
}

// A nation that has lost all its leaders loses every war and is out of the match.
// Runs after reconcileLeadership and warTick, before the win check.
export function decapitationTick(w) {
    ensureWar(w);
    for (const n of w.nations) {
        if (!n.alive || n.active === false || !n.lead || !n.lead.total) continue;
        if (n.lead.lost < n.lead.total) continue; // command still stands
        for (const s in n.relations) {
            if (n.relations[s] !== "war") continue;
            const foe = +s;
            if (!atWar(w, n.slot, foe)) continue; // may have ended earlier this pass
            endWar(w, foe, n.slot, foe); // foe wins, n loses (Defeat)
        }
        n.alive = false; // eliminated — command decapitated
        n.wipedOut = true; // tint its remnant land as a wipeout, like a routed surrender
        w.events.push({id: nextId(w, "e"), t: w.time, type: "conquest", loser: n.slot, decapitated: 1});
    }
}

// Remove a resolved popup from the queue (the modal's Continue action).
export function dismissWarPopup(w, id) {
    ensureWar(w);
    w.warPopups = w.warPopups.filter((p) => p.id !== id);
    return {ok: true};
}
