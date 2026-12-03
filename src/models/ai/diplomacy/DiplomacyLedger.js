// What each nation remembers about every other (n.diplo, saved with the world): wars, damage, peace
// offers and backstabs. This memory is what lets the AI hold a grudge.
import {statOf} from "../perception/PerceptionStats.js";
import {THINK} from "../../../constants/ai/AITuningConstants.js";

export function ensureDiplo(n) {
    if (!n.diplo) n.diplo = {ledger: {}, suing: {}, ceaseFire: {}, warState: {}, trend: 0, val: null};
    return n.diplo;
}

// The ledger entry for a rival, created on first contact.
export function rel(n, slot) {
    const d = ensureDiplo(n);
    let r = d.ledger[slot];
    if (!r)
        r = d.ledger[slot] = {
            wars: 0, // wars fought against this rival
            dealt: 0, // total damage done to the rival (points of value)
            taken: 0, // total damage taken from the rival
            declined: 0, // this nation's peace offers the rival refused, ever; feeds the grudge
            declinedWar: 0, // same, but reset at each war's end; sets how often to offer peace
            honored: 0, // fair peaces the rival accepted or offered
            backstabs: 0, // alliances broken between the two, either way
            lastPeaceAt: -1e9,
            lastAllyAt: -1e9,
            lastWarAt: -1e9,
        };
    if (r.declinedWar == null) r.declinedWar = 0;
    return r;
}

// For every nation, the human included, the value lost since the last pass is split evenly across its
// enemies. Tracking each shot's shooter would need hooks in combat.
export function trackWarDamage(w) {
    const t = w._aiLossAt ?? -1e9;
    if (w.time - t < THINK.lossTrackSec) return;
    w._aiLossAt = w.time;
    for (const n of w.nations) {
        if (!n.alive || n.active === false) continue;
        const d = ensureDiplo(n);
        const cur = statOf(w, n.slot).value;
        const prev = d.val;
        d.val = cur;
        if (prev == null) continue;
        const lost = prev - cur;
        if (lost <= 0) continue;
        const foes = [];
        for (const s in n.relations) if (n.relations[s] === "war") foes.push(+s);
        if (!foes.length) continue;
        const share = lost / foes.length;
        for (const f of foes) {
            rel(n, f).taken += share;
            const foe = w.nations.find((x) => x.slot === f);
            if (foe) rel(foe, n.slot).dealt += share;
        }
    }
}

// Damage taken over damage dealt in n's war with foe; above 1 means n is losing more than it deals.
export function damageRatio(n, foe) {
    const r = rel(n, foe);
    return r.taken / Math.max(1, r.dealt);
}

// Records the end of a war. winner === null is a draw, counted as good faith on both sides.
export function recordWarEnd(w, a, b, winner) {
    const na = w.nations.find((x) => x.slot === a),
        nb = w.nations.find((x) => x.slot === b);
    if (!na || !nb) return;
    const ra = rel(na, b),
        rb = rel(nb, a);
    ra.wars += 1;
    rb.wars += 1;
    ra.declinedWar = rb.declinedWar = 0; // the per-war refusal count dies with the war
    ra.lastPeaceAt = rb.lastPeaceAt = w.time;
    if (winner == null) {
        ra.honored += 1;
        rb.honored += 1;
        ensureDiplo(na).ceaseFire[b] = w.time;
        ensureDiplo(nb).ceaseFire[a] = w.time;
    }
    delete ensureDiplo(na).suing[b];
    delete ensureDiplo(nb).suing[a];
    delete ensureDiplo(na).warState[b];
    delete ensureDiplo(nb).warState[a];
}

// `refuser` turned down a peace offer from `offerer` — the offerer remembers,
// both for this war's cadence and as a lifetime grudge.
export function recordPeaceDeclined(w, offerer, refuser) {
    const n = w.nations.find((x) => x.slot === offerer);
    if (!n) return;
    const r = rel(n, refuser);
    r.declined += 1;
    r.declinedWar += 1;
}

// A pact between a and b just formed. Only the timestamp is kept — forming an
// alliance is not itself a trust signal; honoring or breaking one is.
export function recordAllianceFormed(w, a, b) {
    const na = w.nations.find((x) => x.slot === a),
        nb = w.nations.find((x) => x.slot === b);
    if (na) rel(na, b).lastAllyAt = w.time;
    if (nb) rel(nb, a).lastAllyAt = w.time;
}

// An alliance broken on purpose counts as a backstab on both sides, so future alliances get harder.
export function recordAllianceBroken(w, a, b) {
    const na = w.nations.find((x) => x.slot === a),
        nb = w.nations.find((x) => x.slot === b);
    if (na) rel(na, b).backstabs += 1;
    if (nb) rel(nb, a).backstabs += 1;
}
