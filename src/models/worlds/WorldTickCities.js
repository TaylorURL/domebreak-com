// City growth and rebuilding, and the population trend the HUD shows from the same math.
import {CITY_REGEN, POPULATION, UNITS} from "../../constants/games/GameConstants.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {hasSurrendered, vitalityOf} from "./WorldQueries.js";

// Current GDP over starting GDP speeds up or slows down population growth. Done in one pass,
// since calling gdpOf() per nation was too slow. Nations with no GDP grow at 1x.
function prosperityBySlot(w) {
    const {gdpGrowthFloor, gdpGrowthCap} = POPULATION;
    const econ = new Map(),
        industry = new Map();
    for (const c of w.cities) {
        if (!c.alive) continue;
        econ.set(c.slot, (econ.get(c.slot) || 0) + (c.econ || 0) * vitalityOf(c));
    }
    for (const u of w.units ?? []) {
        const g = u.hp > 0 ? UNITS[u.type].gdpAdd || 0 : 0;
        if (g) industry.set(u.slot, (industry.get(u.slot) || 0) + g);
    }
    const out = new Map();
    for (const n of w.nations ?? []) {
        if (!(n.gdp > 0)) continue;
        const gdp = n.gdp * (econ.get(n.slot) || 0) + (industry.get(n.slot) || 0);
        out.set(n.slot, clamp(gdp / n.gdp, gdpGrowthFloor, gdpGrowthCap));
    }
    return out;
}

// Healthy cities in rich nations grow fastest; damaged ones barely recover.
// Population stops at pop0 * growthCapMult.
export function growCities(w, dt) {
    if (dt <= 0) return;
    const {growthPerSec, growthCapMult} = POPULATION;
    if (growthPerSec <= 0 || growthCapMult <= 1) return;
    const prosperity = prosperityBySlot(w);
    for (const c of w.cities) {
        if (!c.alive) continue;
        const cap = (c.pop0 ?? c.pop) * growthCapMult;
        if (c.pop >= cap) continue;
        const rate = growthPerSec * vitalityOf(c) * (prosperity.get(c.slot) ?? 1);
        c.pop = Math.min(cap, c.pop * (1 + rate * dt));
    }
}

// A damaged city with people rebuilds unless its owner is dead or recently surrendered.
// A destroyed city never comes back.
export function healCities(w, dt) {
    if (dt <= 0) return;
    const rate = CITY_REGEN.hpFracPerSec;
    if (rate <= 0) return;
    const standing = new Set();
    for (const n of w.nations ?? []) {
        if (n.alive && !hasSurrendered(w, n)) standing.add(n.slot);
    }
    for (const c of w.cities) {
        if (!c.alive || !(c.pop > 0) || c.hp >= c.maxHp || !standing.has(c.slot)) continue;
        c.hp = Math.min(c.maxHp, c.hp + c.maxHp * rate * dt);
    }
}

// People gained per second from growth and rebuilding, using the same math as growCities and
// healCities so the HUD matches. Never negative; combat losses aren't counted here.
export function populationTrendOf(w, slot) {
    const {growthPerSec, growthCapMult} = POPULATION;
    const healRate = CITY_REGEN.hpFracPerSec;
    const canGrow = growthPerSec > 0 && growthCapMult > 1;
    const prosperity = canGrow ? (prosperityBySlot(w).get(slot) ?? 1) : 0;
    const n = (w.nations ?? []).find((x) => x.slot === slot);
    const standing = !!n && n.alive && !hasSurrendered(w, n);
    let rate = 0;
    for (const c of w.cities) {
        if (c.slot !== slot || !c.alive) continue;
        const v = vitalityOf(c);
        if (canGrow && c.pop < (c.pop0 ?? c.pop) * growthCapMult) rate += v * (c.pop * growthPerSec * v * prosperity);
        if (standing && healRate > 0 && c.pop > 0 && c.hp < c.maxHp) rate += c.pop * healRate;
    }
    return rate;
}
