// Nine traits per nation, made from the world seed, slot and country code, so a replay gives the same
// result. Saved on n.personality, and created on first read without using the world's random numbers.
import {PERSONALITY} from "../../../constants/ai/AITuningConstants.js";

export const TRAITS = [
    "aggression", // bias toward pressing / opening wars
    "paranoia", // extra defense weight, earlier bunker
    "industrialism", // weight on the economy focus axis — how long industry outranks military
    "navalism", // fleet appetite (only meaningful for coastal nations)
    "spaceRush", // bias toward the Space HQ path once GDP allows
    "decapFocus", // willingness to prioritize leadership strikes
    "loyalty", // readiness to honor alliances vs backstab
    "vindictiveness", // weight of the grudge ledger on future decisions
    "patience", // readiness to endure a stall vs sue for peace
];

// A hash of seed, slot and country code. Using the world's random numbers instead would shift every
// later random draw.
function traitStream(seed, slot, iso) {
    let h = (seed >>> 0) ^ Math.imul(slot + 1, 0x9e3779b1);
    for (let i = 0; i < (iso || "").length; i++) h = Math.imul(h ^ iso.charCodeAt(i), 0x85ebca6b);
    return () => {
        h = (h + 0x6d2b79f5) | 0;
        let t = Math.imul(h ^ (h >>> 15), 1 | h);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The nation's personality, seeding it on first read. Values live in
// [floor, floor + span] and are rounded so saves stay byte-stable.
export function ensurePersonality(w, n) {
    if (n.personality) return n.personality;
    const next = traitStream(w.seed || 1, n.slot, n.iso);
    const p = {};
    for (const t of TRAITS) p[t] = Math.round((PERSONALITY.floor + PERSONALITY.span * next()) * 100) / 100;
    n.personality = p;
    return p;
}
