// The player is slot 0. Only `activeCount` nations fight; the rest stay neutral.
// A hand-picked `aiIsos` list, used by the menu background game, has every nation fight.
import {GDP_FALLBACK_T, GDP_T, NEUTRAL, REAL_POP} from "../../constants/games/GameConstants.js";
import {haversine} from "../../utils/geo/GeodesicUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {cmpStr} from "../../utils/collections/CollectionUtility.js";
import {normalizeRules} from "./GameRules.js";

let _data = null;

// `cityRegion` uses the same provinces the map colors by, so the map always matches who owns
// the land. If it fails to load, cities are grouped by state name instead.
export async function loadGameData() {
    if (_data) return _data;
    const [cities, countries, cityRegion] = await Promise.all([
        fetch("/data/cities.json").then((r) => r.json()),
        fetch("/data/countries.json").then((r) => r.json()),
        fetch("/assets/city-region.json")
            .then((r) => r.json())
            .catch(() => null),
    ]);
    _data = {cities, countries, cityRegion};
    return _data;
}

// One-click choices, in display order, for the player's country and for picking AI enemies.
// Other countries are found by search.
export const GREAT_POWERS = [
    "US",
    "RU",
    "CN",
    "IN",
    "GB",
    "FR",
    "DE",
    "JP",
    "BR",
    "KR",
    "IR",
    "TR",
    "SA",
    "PK",
    "CA",
    "AU",
];

// AI enemies are drawn at random from these, so each game has a different cast.
// Each one needs GDP_T and REAL_POP entries in GameConstants.js.
const POWER_POOL = [
    "US",
    "CN",
    "RU",
    "DE",
    "IN",
    "GB",
    "FR",
    "JP",
    "KR",
    "IT",
    "BR",
    "CA",
    "AU",
    "ES",
    "TR",
    "SA",
    "IR",
    "IL",
    "PK",
    "ID",
    "MX",
    "NL",
    "PL",
    "EG",
    "UA",
    "ZA",
    "TW",
    "SE",
    "AE",
    "NG",
];

// The same random generator as WorldState.js, so one seed always gives the same nations
// and saves and replays stay the same.
function seededRng(seed) {
    let a = seed >>> 0 || 1;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Seeded Fisher-Yates shuffle (returns a new array; input untouched).
function shuffled(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// Used to space the fighting nations apart. Falls back to the first city.
function capitalOf(data, iso) {
    const arr = data.cities[iso];
    if (!arr?.length) return null;
    const cap = arr.find((c) => c.cap) || arr[0];
    return {lng: cap.lng, lat: cap.lat};
}

// Adds random nations from `pool` whose capitals are at least NEUTRAL.scatterMinKm from the rest.
// If none fits, it takes the farthest one, so the list always reaches `count`.
export function pickActiveIsos(data, participants, pool, count, seed = 1) {
    const active = participants.filter((iso) => data.cities[iso]?.length);
    const caps = active.map((iso) => capitalOf(data, iso)).filter(Boolean);
    const rng = seededRng(seed);
    const cand = shuffled(
        pool.filter((iso) => data.cities[iso]?.length && !active.includes(iso)),
        rng,
    );
    const minGapKm = NEUTRAL.scatterMinKm;
    const minDistOf = (cap) => {
        if (!caps.length) return Infinity;
        let m = Infinity;
        for (const cc of caps) m = Math.min(m, haversine(cap.lng, cap.lat, cc.lng, cc.lat));
        return m;
    };
    const take = (i) => {
        const iso = cand.splice(i, 1)[0];
        active.push(iso);
        caps.push(capitalOf(data, iso));
    };
    while (active.length < count && cand.length) {
        // First choice that clears the spacing gate (shuffled order → random pick).
        let picked = cand.findIndex((iso) => {
            const cap = capitalOf(data, iso);
            return cap && minDistOf(cap) >= minGapKm;
        });
        // Crowded: nobody clears the gate — take the farthest remaining instead.
        if (picked < 0) {
            let bestD = -1;
            for (let i = 0; i < cand.length; i++) {
                const cap = capitalOf(data, cand[i]);
                if (!cap) continue;
                const d = minDistOf(cap);
                if (d > bestD) {
                    bestD = d;
                    picked = i;
                }
            }
        }
        if (picked < 0) break;
        take(picked);
    }
    return active;
}

// With no `aiIsos`, every country is in, sorted by GDP then ISO so slots stay the same for
// saves and replays. With `aiIsos`, only those countries exist.
export function buildSetup(data, playerIso, aiIsos, seed, opts = {}) {
    let chosen;
    if (aiIsos == null) {
        const rest = Object.keys(data.cities)
            .filter((iso) => iso !== playerIso && data.cities[iso]?.length)
            .sort((a, b) => (GDP_T[b] || GDP_FALLBACK_T) - (GDP_T[a] || GDP_FALLBACK_T) || cmpStr()(a, b));
        chosen = (data.cities[playerIso]?.length ? [playerIso] : []).concat(rest);
    } else {
        const others = aiIsos.filter((i) => i !== playerIso && data.cities[i]?.length);
        chosen = [playerIso, ...others].filter((iso) => data.cities[iso]?.length);
    }
    // In a whole-world game only `activeCount` nations fight, since about 222 at once is
    // too many to run. A short `aiIsos` list is small enough for all of them to fight.
    let activeSet = null;
    if (aiIsos == null) {
        const participants = (opts.participantIsos?.length ? opts.participantIsos : [playerIso]).filter(
            (iso) => data.cities[iso]?.length,
        );
        // AI nations the player picked always fight. Drops bad codes, human players
        // and repeats.
        const pins = [
            ...new Set(
                (opts.aiPicks || [])
                    .map((s) => String(s).toUpperCase())
                    .filter((iso) => data.cities[iso]?.length && !participants.includes(iso)),
            ),
        ];
        // Picked nations still can't go past NEUTRAL.maxActive.
        const forced = [...participants, ...pins].slice(0, NEUTRAL.maxActive);
        // Picking more nations than activeCount makes the war bigger, up to maxActive.
        const count = clamp(
            Math.max(opts.activeCount || NEUTRAL.defaultActive, forced.length),
            NEUTRAL.minActive,
            NEUTRAL.maxActive,
        );
        activeSet = new Set(pickActiveIsos(data, forced, opts.seedPool || POWER_POOL, count, seed || 1));
    }
    const nations = [],
        cities = [];
    const cityRegion = data.cityRegion || null;
    chosen.forEach((iso, slot) => {
        const cn = data.countries.find((c) => c.iso === iso);
        nations.push({
            slot,
            iso,
            name: cn?.name || iso,
            isAi: iso !== playerIso,
            gdp: GDP_T[iso] || GDP_FALLBACK_T,
            active: activeSet ? activeSet.has(iso) : true,
        });
        const arr = data.cities[iso];
        const metroTotal = arr.reduce((s, c) => s + (c.p || 0), 0) || 1;
        const realPop = REAL_POP[iso];
        arr.forEach((c, i) => {
            const econ = (c.p || 0) / metroTotal; // this state's share of the national economy
            const pop = realPop ? Math.round(realPop * econ) : c.p || 0;
            const id = `${iso}-${i}`;
            cities.push({
                id,
                slot,
                name: c.n,
                state: c.s,
                // The province is captured and colored as one piece. Null when unknown;
                // those cities are grouped by state name.
                region: cityRegion?.[id] ?? null,
                cap: c.cap,
                pop,
                econ,
                lng: c.lng,
                lat: c.lat,
            });
        });
    });
    const belligerents = activeSet ? chosen.filter((iso) => activeSet.has(iso)) : chosen;
    const rules = normalizeRules(opts.rules);
    // A balanced start gives every fighting nation the average GDP and population.
    // Neutrals keep their real sizes.
    if (rules.balanced) applyBalanced(nations, cities);
    return {mySlot: 0, seed: seed || 1, nations, cities, belligerents, rules};
}

function applyBalanced(nations, cities) {
    const activeNations = nations.filter((n) => n.active !== false);
    if (!activeNations.length) return;
    const totalGdp = activeNations.reduce((s, n) => s + (n.gdp || 0), 0);
    const avgGdp = totalGdp / activeNations.length;
    const activeSlots = new Set(activeNations.map((n) => n.slot));
    const popBySlot = new Map();
    for (const c of cities) {
        if (!activeSlots.has(c.slot)) continue;
        popBySlot.set(c.slot, (popBySlot.get(c.slot) || 0) + (c.pop || 0));
    }
    const totalPop = [...popBySlot.values()].reduce((s, p) => s + p, 0);
    const avgPop = totalPop / activeNations.length;
    for (const n of activeNations) n.gdp = avgGdp;
    for (const c of cities) {
        if (!activeSlots.has(c.slot)) continue;
        const nationTotal = popBySlot.get(c.slot) || 0;
        if (nationTotal <= 0) continue;
        const share = (c.pop || 0) / nationTotal; // per-city weight within the nation
        c.pop = Math.max(1, Math.round(avgPop * share));
    }
}
