// Read-only world accessors: economy (gdp/income/upkeep), territory, sensor
// coverage, and defense-range queries. No mutation of world state.
import {haversine, withinKm} from "../../utils/geo/GeodesicUtility.js";
import {countryGidAt, countryLandCells} from "../../utils/geo/CountryOwnerUtility.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {nationOf} from "./WorldState.js";
import {
    AIRBORNE_ALT,
    ECONOMY,
    FALLOUT,
    INDUSTRY,
    MIN_SEP,
    NEUTRAL,
    RADAR_RANGE_MULT,
    STABILITY,
    TERRITORY_RADIUS,
    UNITS,
} from "../../constants/games/GameConstants.js";
import {clamp, clamp01} from "../../utils/math/MathUtility.js";

// The tick uses this for damage and the map for how dark the cloud looks, so what
// players see always matches the danger.
export function falloutIntensity(age) {
    if (age <= 0 || age >= FALLOUT.lifeSec) return 0;
    if (age < FALLOUT.riseSec) return age / FALLOUT.riseSec;
    const fadeStart = FALLOUT.lifeSec * FALLOUT.fadeFrac;
    if (age <= fadeStart) return 1;
    return Math.max(0, 1 - (age - fadeStart) / (FALLOUT.lifeSec - fadeStart));
}

// Fallout dose falloff (0..1) at distance distKm from the cloud center: full dose
// at the core, tapering to edgeFalloff at radiusKm, zero beyond.
export function falloutProximity(distKm, radiusKm) {
    if (distKm >= radiusKm) return 0;
    return 1 - (1 - FALLOUT.edgeFalloff) * (distKm / radiusKm);
}

// The worst dose and the longest time left among the clouds over a point.
// `dose × FALLOUT.dmgPerSec` is the health lost per second there.
export function falloutDoseAt(w, lng, lat) {
    let dose = 0,
        remain = 0;
    for (const fx of w.effects || []) {
        if (fx.type !== "fallout") continue;
        const prox = falloutProximity(haversine(fx.lng, fx.lat, lng, lat), fx.radiusKm);
        if (prox <= 0) continue;
        const d = prox * falloutIntensity(fx.age);
        if (d > dose) dose = d;
        const r = FALLOUT.lifeSec - fx.age;
        if (r > remain) remain = r;
    }
    return {dose, remain};
}

export function atWar(w, a, b) {
    if (a === b) return false;
    const n = nationOf(w, a);
    return !!(n && n.relations[b] === "war");
}

// Inactive nations are neutral: they never build or fight and can't be attacked.
// A nation with no `active` flag counts as active.
export function isActive(w, slot) {
    const n = nationOf(w, slot);
    return !n ? false : n.active !== false;
}

// Display name for a slot, with a fallback for unnamed nations.
export function nationName(w, slot) {
    return nationOf(w, slot)?.name || `Nation ${slot}`;
}

// True while a lost war's defeat penalty hasn't faded yet. Uses the same window as the
// stability penalty, so it matches the "shaken for a year" the Defeat popup promises.
export function hasSurrendered(w, n) {
    const defeats = n?.defeatPenalties;
    if (!defeats?.length) return false;
    return defeats.some((p) => w.time - p.t0 < STABILITY.defeatSec);
}

// How much of a city still works, from 0 (dead) to 1 (full health). Its people and
// economy are scaled by this everywhere.
export function vitalityOf(c) {
    if (!c || !c.alive) return 0;
    const max = c.maxHp || 1;
    return clamp01((c.hp ?? max) / max);
}

// Flat points/s produced by a nation's standing industry structures.
export function industryOutputOf(w, slot) {
    let sum = 0;
    for (const u of w.units) if (u.slot === slot && u.hp > 0) sum += UNITS[u.type].output || 0;
    return sum;
}

// Effective GDP in $T — the real-world base scaled by the share of the economy
// still standing, plus everything the nation's industry has built on top.
export function gdpOf(w, slot) {
    const n = nationOf(w, slot);
    if (!n) return 0;
    let econ = 0,
        add = 0;
    for (const c of w.cities) if (c.slot === slot && c.alive) econ += (c.econ || 0) * vitalityOf(c);
    for (const u of w.units) if (u.slot === slot && u.hp > 0) add += UNITS[u.type].gdpAdd || 0;
    return n.gdp * econ + add;
}

// The one income formula, used by both the per-nation readers below and the tick,
// so they always agree.
function incomeFrom(n, econVit, cityVit, indOut) {
    if (n.gdp > 0)
        return (
            (ECONOMY.incomeBase + ECONOMY.incomeGdpCoef * Math.sqrt(n.gdp) * econVit + indOut) * (n.commandMult ?? 1)
        );
    return (ECONOMY.fallbackBase + cityVit * ECONOMY.fallbackPerCity + indOut) * (n.commandMult ?? 1);
}

function upkeepFrom(n, upkeepSum) {
    return n?.isAi ? upkeepSum * ECONOMY.aiUpkeepMult : upkeepSum;
}

// Losing the richest states hurts income most. Industry adds a flat amount, so a small
// nation can build its way up. Points are meant to be scarce.
export function incomeOf(w, slot) {
    const n = nationOf(w, slot);
    if (!n) return 0;
    const ind = industryOutputOf(w, slot);
    let econ = 0,
        vit = 0;
    for (const c of w.cities) {
        if (c.slot !== slot || !c.alive) continue;
        const v = vitalityOf(c);
        econ += (c.econ || 0) * v;
        vit += v;
    }
    return incomeFrom(n, econ, vit, ind);
}

export function upkeepOf(w, slot) {
    let sum = 0;
    for (const u of w.units) if (u.slot === slot && u.hp > 0) sum += UNITS[u.type].upkeep ?? 0;
    return upkeepFrom(nationOf(w, slot), sum);
}

export function netIncomeOf(w, slot) {
    return incomeOf(w, slot) - upkeepOf(w, slot);
}

// One pass over cities and units for every nation's numbers. Doing it per nation took
// over a million steps per tick.
export function slotEconomyAggregates(w) {
    const agg = new Map();
    const of = (slot) => {
        let a = agg.get(slot);
        if (!a) agg.set(slot, (a = {econVit: 0, cityVit: 0, pop: 0, basePop: 0, indOut: 0, upkeep: 0}));
        return a;
    };
    for (const c of w.cities) {
        const a = of(c.slot);
        a.basePop += c.pop0 ?? c.pop ?? 0;
        if (!c.alive) continue;
        const v = vitalityOf(c);
        a.econVit += (c.econ || 0) * v;
        a.cityVit += v;
        a.pop += (c.pop || 0) * v;
    }
    for (const u of w.units) {
        if (u.hp <= 0) continue;
        const def = UNITS[u.type],
            a = of(u.slot);
        a.indOut += def.output || 0;
        a.upkeep += def.upkeep ?? 0;
    }
    return agg;
}

// netIncomeOf computed from a slotEconomyAggregates() entry — identical formula,
// no world scan. `a` may be undefined for a slot with no cities or units.
export function netIncomeFromAgg(n, a) {
    if (!a) return incomeFrom(n, 0, 0, 0);
    return incomeFrom(n, a.econVit, a.cityVit, a.indOut) - upkeepFrom(n, a.upkeep);
}

// Living population: each city's people scaled by its vitality, so damage bleeds
// population continuously rather than only at death.
export function populationOf(w, slot) {
    let p = 0;
    for (const c of w.cities) if (c.slot === slot && c.alive) p += (c.pop || 0) * vitalityOf(c);
    return p;
}

// Living industry structures a nation currently fields (all kind:"industry" types).
export function industryCountOf(w, slot) {
    let n = 0;
    for (const u of w.units) if (u.slot === slot && u.hp > 0 && UNITS[u.type].kind === "industry") n++;
    return n;
}

// Queued industry counts against the limit just like built industry (see queueUnit).
export function industryPendingOf(w, slot) {
    const n = nationOf(w, slot);
    if (!n?.prod) return 0;
    let q = 0;
    for (const it of n.prod.queue) {
        if (it.kind === "unit" && UNITS[it.type]?.kind === "industry") q++;
    }
    const cur = n.prod.current?.item;
    if (cur?.kind === "unit" && UNITS[cur.type]?.kind === "industry") q++;
    return q;
}

// Max industry structures a nation may sustain, scaled by its living population.
// Losing cities lowers the ceiling; surplus structures above it are grandfathered.
export function industryCapOf(w, slot) {
    const pop = populationOf(w, slot);
    return clamp(INDUSTRY.base + Math.floor(pop / INDUSTRY.popPer), INDUSTRY.base, INDUSTRY.max);
}

// A point belongs to `slot` if the nearest living city is slot's and within TERRITORY_RADIUS.
// So nobody can build closer to a rival's city than to their own.
export function inTerritory(w, slot, lng, lat) {
    let nearestSlot = -1,
        nearest = Infinity;
    for (const c of w.cities) {
        if (!c.alive) continue;
        // A city farther away in latitude alone can't be nearest, so skip the slow math.
        // This runs on every mouse move while placing, so it must be fast.
        if (Math.abs(c.lat - lat) * 111.19 >= nearest) continue;
        const d = haversine(c.lng, c.lat, lng, lat);
        if (d < nearest) {
            nearest = d;
            nearestSlot = c.slot;
        }
    }
    return nearestSlot === slot && nearest <= TERRITORY_RADIUS;
}

// Holds the AI to its real border, the same one the player places within, since
// `inTerritory` spills into neighbors' land. False at sea.
export function inOwnCountry(w, slot, lng, lat) {
    const gid = toGid3(nationOf(w, slot)?.iso);
    return gid != null && countryGidAt(lng, lat) === gid;
}

// A nation can build in its own country, or in another country where it holds the nearest
// city. Taking provinces grows where it can build without leaking across borders.
export function inControlledTerritory(w, slot, lng, lat) {
    if (inOwnCountry(w, slot, lng, lat)) return true;
    const gid = countryGidAt(lng, lat);
    if (gid == null) return false; // ocean / unclaimed — naval placement uses inTerritory
    let nearest = null,
        best = Infinity;
    for (const c of w.cities) {
        if (!c.alive) continue;
        if (Math.abs(c.lat - lat) * 111.19 >= best) continue; // meridian-arc reject (see inTerritory)
        const d = haversine(c.lng, c.lat, lng, lat);
        if (d < best) {
            best = d;
            nearest = c;
        }
    }
    if (!nearest || nearest.slot !== slot || best > TERRITORY_RADIUS) return false;
    return countryGidAt(nearest.lng, nearest.lat) === gid;
}

// A Set, so the per-city capture checks don't search every nation each time.
export function neutralSlotSet(w) {
    const s = new Set();
    for (const n of w.nations) if (n.active === false) s.add(n.slot);
    return s;
}

// A city held by a passive neutral nation.
export function isNeutralCity(w, c) {
    if (!c || !c.alive) return false;
    const n = nationOf(w, c.slot);
    return !!n && n.active === false;
}

// slot's living cities.
function ownAliveCities(w, slot) {
    const out = [];
    for (const c of w.cities) if (c.alive && c.slot === slot) out.push(c);
    return out;
}

// True when slot fields a living city within maxKm of (lng, lat) — the adjacency
// gate on annexation, so a nation can only absorb neutral land bordering its own.
export function bordersTerritory(w, slot, lng, lat, maxKm) {
    for (const c of w.cities) {
        if (c.alive && c.slot === slot && withinKm(c.lng, c.lat, lng, lat, maxKm)) return true;
    }
    return false;
}

// Can slot annex city c right now? It must be a bordering neutral city.
export function annexableBySlot(w, slot, c, maxKm = NEUTRAL.annexBorderKm) {
    return isNeutralCity(w, c) && bordersTerritory(w, slot, c.lng, c.lat, maxKm);
}

// The nearest neutral city slot could annex, or null. Used by the AI and the capture HUD.
export function nearestAnnexTarget(w, slot, lng, lat, maxKm = NEUTRAL.annexBorderKm) {
    const neutral = neutralSlotSet(w);
    if (!neutral.size) return null;
    const own = ownAliveCities(w, slot);
    if (!own.length) return null;
    let best = null,
        bd = Infinity;
    for (const c of w.cities) {
        if (!c.alive || !neutral.has(c.slot)) continue;
        const d = haversine(c.lng, c.lat, lng, lat);
        if (d >= bd) continue;
        if (own.some((o) => withinKm(o.lng, o.lat, c.lng, c.lat, maxKm))) {
            bd = d;
            best = c;
        }
    }
    return best;
}

// Does slot border ANY annexable neutral land? Cheap existence check the AI reads
// to decide whether to raise an expansion force at all.
export function hasAnnexTargets(w, slot, maxKm = NEUTRAL.annexBorderKm) {
    const neutral = neutralSlotSet(w);
    if (!neutral.size) return false;
    const own = ownAliveCities(w, slot);
    if (!own.length) return false;
    for (const c of w.cities) {
        if (!c.alive || !neutral.has(c.slot)) continue;
        if (own.some((o) => withinKm(o.lng, o.lat, c.lng, c.lat, maxKm))) return true;
    }
    return false;
}

// Radar emission radius of a unit type (km): dedicated sensors use their range;
// aircraft carry their own set, each type with its own strength.
export function radarRangeOf(type) {
    const def = UNITS[type];
    return def.radarKm || (def.detect ? def.range : 0);
}

// A based aircraft can only fight (or radiate) while airborne, climbed clear
// of the base. Shared by radar linkage, sensor coverage, and the combat tick.
export function airborne(u) {
    return !u.baseId || (u.alt || 0) > AIRBORNE_ALT;
}

// warnOnly radars and parked aircraft don't count. Decides the RADAR_RANGE_MULT bonus
// in defenseRange().
export function radarLinked(w, d) {
    return w.units.some((r) => {
        if (r.slot !== d.slot || r.hp <= 0) return false;
        if (UNITS[r.type].warnOnly) return false; // OTH tracks are too coarse to cue interceptors
        const km = radarRangeOf(r.type);
        if (!km) return false;
        if (r.baseId && !airborne(r)) return false; // a parked jet radiates nothing
        return haversine(r.lng, r.lat, d.lng, d.lat) <= km;
    });
}

// Defense units also see their own firing range, so they can shoot without a warning,
// just with no head start. Fog of war and missile detection read this list.
export function sensorsOf(w, slot) {
    const list = [];
    for (const r of w.units) {
        if (r.slot !== slot || r.hp <= 0) continue;
        if (r.baseId && !airborne(r)) continue;
        const def = UNITS[r.type];
        const km = radarRangeOf(r.type) || (def.kind === "defense" ? def.range : 0);
        if (km)
            list.push({
                id: r.id, // stable identity so a moving emitter's fog bubble tracks it smoothly
                lng: r.lng,
                lat: r.lat,
                km,
                asw: !!def.asw,
                sonarKm: def.asw ? def.sonarKm || 0 : 0,
            });
    }
    return list;
}

// Anti-submarine sensors only: platforms flagged asw:true, radiating a sonar
// bubble of sonarKm. Submerged hulls are detected only within one of these.
export function subSensorsOf(w, slot) {
    const list = [];
    for (const r of w.units) {
        if (r.slot !== slot || r.hp <= 0) continue;
        if (r.baseId && !airborne(r)) continue;
        const def = UNITS[r.type];
        if (!def.asw) continue;
        const km = def.sonarKm || 0;
        if (km) list.push({lng: r.lng, lat: r.lat, km});
    }
    return list;
}

export function sensorsCover(sensors, lng, lat) {
    return sensors.some((s) => haversine(s.lng, s.lat, lng, lat) <= s.km);
}

// Living, active allies. Allies share radar (sharedSensorsOf) and air defense (stepCombat).
export function alliedSlots(w, slot) {
    if (!w.nations) return [];
    const n = nationOf(w, slot);
    if (!n || !n.relations) return [];
    const out = [];
    for (const s in n.relations) {
        if (n.relations[s] !== "ally") continue;
        const a = nationOf(w, +s);
        if (a && a.alive && a.active !== false) out.push(+s);
    }
    return out;
}

// A nation's own sensors plus every living ally's. sensorsOf returns a new list,
// so adding to it is safe.
export function sharedSensorsOf(w, slot) {
    const list = sensorsOf(w, slot);
    for (const a of alliedSlots(w, slot)) list.push(...sensorsOf(w, a));
    return list;
}

// The anti-submarine counterpart to sharedSensorsOf: own sonar bubbles plus
// every ally's, so a coalition's ASW net reveals subs for all its members.
export function sharedSubSensorsOf(w, slot) {
    const list = subSensorsOf(w, slot);
    for (const a of alliedSlots(w, slot)) list.push(...subSensorsOf(w, a));
    return list;
}

// Is (lng, lat) covered by slot's own OR any ally's sensors? Used at launch to
// cue a whole coalition off one member's array.
export function sharedSensedBy(w, slot, lng, lat) {
    return sensorsCover(sharedSensorsOf(w, slot), lng, lat);
}

// Uses the same radars the map overlay draws, so it matches the rings the player sees.
// Slow on big countries, so callers cache it.
export function radarLandCoverage(w, slot) {
    const n = nationOf(w, slot);
    const {cells, area} = countryLandCells(toGid3(n?.iso));
    if (!area) return 0;
    const emitters = [];
    for (const r of w.units) {
        if (r.slot !== slot || r.hp <= 0) continue;
        if (r.baseId && !airborne(r)) continue; // a parked jet radiates nothing
        const km = radarRangeOf(r.type);
        if (km > 0) emitters.push({lng: r.lng, lat: r.lat, km});
    }
    if (!emitters.length) return 0;
    let covered = 0;
    for (const cell of cells) {
        for (const e of emitters) {
            if (haversine(e.lng, e.lat, cell.lng, cell.lat) <= e.km) {
                covered += cell.w;
                break;
            }
        }
    }
    return covered / area;
}

// Submarines show only under sonar (subSensorsOf); everything else shows under radar.
// A nation always sees its own units.
export function unitVisibleTo(w, viewerSlot, u, sensors, subSensors) {
    if (u.slot === viewerSlot) return true;
    if (UNITS[u.type]?.submarine) {
        return sensorsCover(subSensors ?? subSensorsOf(w, viewerSlot), u.lng, u.lat);
    }
    return sensorsCover(sensors ?? sensorsOf(w, viewerSlot), u.lng, u.lat);
}

export function defenseRange(w, d) {
    const base = UNITS[d.type].range;
    if (UNITS[d.type].kind !== "defense") return base;
    return base * (radarLinked(w, d) ? RADAR_RANGE_MULT : 1);
}

// Targets closer than this can't be hit. Radar never shrinks it. 0 when a unit has none.
export function defenseMinRange(_w, d) {
    return UNITS[d.type].minRange || 0;
}

// Returns the human-readable reason a structure can't be sited here, or null
// if the spot is clear (minimum separation from cities and living units).
export function placementBlocked(w, lng, lat, ignoreUnitId) {
    // withinKm's latitude reject keeps this cheap — it runs on every placement
    // mousemove over the full city and unit lists.
    if (w.cities.some((c) => withinKm(c.lng, c.lat, lng, lat, MIN_SEP))) return "Too close to a city.";
    if (w.units.some((u) => u.id !== ignoreUnitId && u.hp > 0 && withinKm(u.lng, u.lat, lng, lat, MIN_SEP)))
        return "Too close to another unit.";
    return null;
}
