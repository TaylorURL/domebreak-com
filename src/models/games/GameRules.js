// Match rules the player picks before a game. The roster rules and startPoints are used at setup;
// the rest stay on `world.rules` and the tick reads them during play.
import {DIPLOMACY, NEUTRAL, START_POINTS} from "../../constants/games/GameConstants.js";
import {clamp} from "../../utils/math/MathUtility.js";

export const DEFAULT_RULES = Object.freeze({
    activeCount: NEUTRAL.defaultActive, // participating nations in the match
    startPoints: START_POINTS, // opening points every nation starts with
    dominationPopFrac: DIPLOMACY.dominationPopFrac, // world-pop share that wins the war
    playerGraceSec: DIPLOMACY.playerGraceSec, // opening ceasefire during which nobody may declare war
    balanced: false, // equalize GDP/pop across nations for a level opening
    aiPicks: [], // ISOs the player pinned as AI belligerents ([] = fully random)
});

// GameRulesForm draws one control per entry. `sp`/`mp` say whether a rule shows in
// single-player, multiplayer or both.
const RULES_META = [
    {
        key: "activeCount",
        label: "Active Nations",
        help: "How many nations actually fight this war. The rest of the map stays as passive, capturable neutrals.",
        type: "range",
        min: NEUTRAL.minActive,
        max: NEUTRAL.maxActive,
        step: 1,
        format: (v) => `${v}`,
        sp: true,
        mp: true,
    },
    {
        key: "startPoints",
        label: "Starting Points",
        help: "Points every nation starts with. Higher = faster opening buildouts.",
        type: "range",
        min: 100,
        max: 2000,
        step: 50,
        format: (v) => `${v}`,
        sp: true,
        mp: true,
    },
    {
        key: "dominationPopFrac",
        label: "Domination Threshold",
        help: "Share of surviving world population you must hold to win by domination.",
        type: "range",
        min: 0.25,
        max: 0.9,
        step: 0.05,
        format: (v) => `${Math.round(v * 100)}%`,
        sp: true,
        mp: true,
    },
    {
        key: "playerGraceSec",
        label: "Opening Grace",
        help: "Seconds at match start during which no nation, human or AI, may declare war. Up to one full hour.",
        type: "range",
        min: 0,
        max: 3600,
        step: 30,
        format: formatGrace,
        sp: true,
        mp: true,
    },
    {
        key: "balanced",
        label: "Balanced Start",
        help: "Equalize every nation's GDP and population at match start so no one begins with an economic edge.",
        type: "toggle",
        sp: true,
        mp: true,
    },
];

// Pretty-print a grace duration: "45s" under a minute, "5m" / "5m 30s" under an
// hour, "1h" at the top of the range.
function formatGrace(sec) {
    const s = Math.max(0, Math.round(sec));
    if (s < 60) return `${s}s`;
    if (s >= 3600) return "1h";
    const m = Math.floor(s / 60),
        r = s % 60;
    return r === 0 ? `${m}m` : `${m}m ${r}s`;
}

// Fills in defaults and clamps each rule so bad input can't reach the game.
// Unknown keys are dropped.
export function normalizeRules(input) {
    const out = {...DEFAULT_RULES, aiPicks: []};
    if (!input || typeof input !== "object") return out;
    // aiPicks has its own picker, not a RULES_META control, so it's cleaned here:
    // uppercase, no repeats, at most NEUTRAL.maxActive.
    if (Array.isArray(input.aiPicks)) {
        out.aiPicks = [...new Set(input.aiPicks.map((s) => String(s).toUpperCase()).filter(Boolean))].slice(
            0,
            NEUTRAL.maxActive,
        );
    }
    for (const meta of RULES_META) {
        const raw = input[meta.key];
        if (raw == null) continue;
        if (meta.type === "toggle") {
            out[meta.key] = !!raw;
            continue;
        }
        const num = Number(raw);
        if (!Number.isFinite(num)) continue;
        out[meta.key] = clamp(num, meta.min, meta.max);
    }
    return out;
}

// Rules shown in a given flow (sp | mp). Consumers render one control per entry.
export function rulesForMode(mode) {
    return RULES_META.filter((m) => m[mode]);
}
