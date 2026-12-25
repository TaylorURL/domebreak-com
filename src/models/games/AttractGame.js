import {MAX_SLOTS} from "../../constants/games/GameConstants.js";
import {atWar, createWorld, declareWar} from "../worlds/World.js";
import {buildSetup} from "./NewGame.js";

// The AI-only game behind the menu: who fights in it, and how its wars start.

const CAST_SIZE = MAX_SLOTS; // fill every belligerent slot the engine supports (16)
const SIM_SPEED = 4; // wall-clock drama without the 10× blur

// Nations to pick from, by region. Only 16 can fight (MAX_SLOTS), so picks are spread over every
// continent to put wars all over the globe.
const DEMO_REGIONS = {
    americas: ["US", "CA", "BR", "AR", "MX", "CO"],
    europe: ["GB", "FR", "DE", "IT", "ES", "PL", "UA"],
    mideast: ["RU", "TR", "IR", "SA", "EG", "PK"],
    asia: ["CN", "IN", "JP", "KR", "ID", "TH", "VN"],
    africa: ["ZA", "NG", "DZ"],
    oceania: ["AU"],
};

// Round-robin draft: shuffle each region, then pull one per region in rotation
// until the cast is full. Guarantees geographic spread every remount.
function draftCast(data) {
    const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
    const buckets = Object.values(DEMO_REGIONS).map((r) => shuffle(r.filter((iso) => data.cities[iso]?.length)));
    const cast = [];
    for (let i = 0; cast.length < CAST_SIZE && buckets.some((b) => b.length); i++) {
        const b = buckets[i % buckets.length];
        if (b.length) cast.push(b.shift());
    }
    return cast;
}

export function demoWorld(data) {
    // Throwaway spectacle — Math.random is fine here, determinism only matters in real games.
    const cast = draftCast(data);
    const setup = buildSetup(data, cast[0], cast.slice(1), Math.floor(Math.random() * 1e9) || 1);
    setup.nations.forEach((n) => {
        n.isAi = true;
    });
    const w = createWorld(setup);
    w.speed = SIM_SPEED;
    w.paused = false;
    // Attract mode is pure spectacle — the war director ignites fronts at t=0,
    // so bypass the opening-grace ceasefire that would otherwise reject them.
    if (w.rules) w.rules.playerGraceSec = 0;
    return w;
}

export function igniteFront(w) {
    const live = w.nations.filter((n) => n.alive);
    const pairs = [];
    for (const a of live)
        for (const b of live) {
            if (a.slot < b.slot && !atWar(w, a.slot, b.slot)) pairs.push([a.slot, b.slot]);
        }
    if (!pairs.length) return;
    const [a, b] = pairs[(Math.random() * pairs.length) | 0];
    declareWar(w, a, b);
}
