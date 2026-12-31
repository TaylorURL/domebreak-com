// Wiki data, built from the game's UnitConstants.js so the wiki always matches the game.
import {UNITS, UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {WARHEADS} from "@game/constants/warheads/WarheadConstants.js";
import {CATEGORIES} from "../../constants/wiki/WikiConstants.js";

// Warhead names, taken from the game's warhead list so the wiki uses the same names.
const WARHEAD_LABEL = Object.fromEntries(Object.entries(WARHEADS).map(([id, w]) => [id, w.name]));

// The base an aircraft flies from: the first unit whose `wing` lists it, or null.
function deployedFromLabel(id) {
    const carriers = [];
    for (const [carrierId, u] of Object.entries(UNITS)) {
        if (Array.isArray(u.wing) && u.wing.includes(id)) carriers.push(UNITS[carrierId].label);
    }
    return carriers.length ? carriers.join(" / ") : null;
}

// Never rounds, so the wiki shows the game's exact numbers.
function fmt(n, unit) {
    if (n == null) return null;
    return unit ? `${n} ${unit}` : String(n);
}

// A unit's stat rows, read from real game fields. Empty rows are dropped, so a card shows
// only stats that apply.
function buildStats(u) {
    const rows = [];

    if (u.range != null && u.damage != null) {
        rows.push(["Weapon range", fmt(u.range, "km")]);
        rows.push(["Damage", fmt(u.damage)]);
    }
    if (u.range != null && u.intercept != null) {
        const rangeLabel = u.minRange ? `${u.minRange} to ${u.range} km` : fmt(u.range, "km");
        rows.push(["Engagement range", rangeLabel]);
        rows.push(["Intercept chance", `${Math.round(u.intercept * 100)}%`]);
        if (u.antiBallistic) rows.push(["Anti-ballistic", "Yes"]);
    }
    if (u.detect && u.intercept == null && u.damage == null) {
        rows.push(["Detection range", fmt(u.range, "km")]);
        rows.push(["Cues interceptors", u.warnOnly ? "No, warning only" : "Yes"]);
    }
    if (u.reload != null) rows.push(["Reload", fmt(u.reload, "s")]);
    if (u.fireCost != null) rows.push(["Fire cost", fmt(u.fireCost)]);

    if (u.airSpeed != null) rows.push(["Air speed", fmt(u.airSpeed, "km/s")]);
    if (u.navalSpeed != null) rows.push(["Cruise speed", fmt(u.navalSpeed, "km/s")]);
    if (u.landSpeed != null) rows.push(["Ground speed", fmt(u.landSpeed, "km/s")]);

    if (u.radarKm && !u.detect) rows.push(["Organic radar", fmt(u.radarKm, "km")]);
    if (u.sonarKm) rows.push(["ASW sonar", fmt(u.sonarKm, "km")]);

    if (u.capacity) rows.push(["Embark capacity", `${u.capacity} ground units`]);

    if (u.submarine) rows.push(["Stealth", "Submerged, invisible to radar"]);

    if (u.capture) rows.push(["Can capture cities", "Yes"]);

    if (u.output != null) rows.push(["Income", `+${u.output} pts/s`]);
    if (u.gdpAdd != null) rows.push(["GDP", `+$${u.gdpAdd.toFixed(2)} T`]);
    if (u.coastal) rows.push(["Sited", "Coastal only"]);

    if (Array.isArray(u.wing) && u.wing.length) {
        rows.push([
            "Fields the wing",
            u.wing
                .map((w) => UNITS[w]?.label)
                .filter(Boolean)
                .join(" · "),
        ]);
    }

    if (Array.isArray(u.ammo) && u.ammo.length) {
        rows.push(["Armament", u.ammo.map((a) => WARHEAD_LABEL[a] || a).join(" / ")]);
    }

    return rows;
}

// A single wiki row, denormalized from the source unit so the view layer never
// touches the game registry directly.
function buildEntry(id) {
    const u = UNITS[id];
    if (!u) return null;
    const deployedFrom = deployedFromLabel(id);
    const requires = u.requires ? UNITS[u.requires]?.label : null;
    const requiresUnit = u.requiresUnit ? UNITS[u.requiresUnit]?.label : null;
    return {
        id,
        icon: UNIT_ICON[id] || id,
        label: u.label,
        summary: u.desc || null,
        cost: u.cost,
        upkeep: u.upkeep,
        buildTime: u.buildTime,
        hp: u.hp,
        maxCount: u.maxCount || null,
        // A hangar unit "deploys" its aircraft; a ground unit "requires" a base. Only the
        // one that applies is shown.
        deployedFrom,
        requiresUnit: requiresUnit || (requires ? requires : null),
        stats: buildStats(u),
    };
}

// Unknown unit ids and empty categories drop out.
export const CATEGORIES_WITH_UNITS = CATEGORIES.map((c) => ({
    ...c,
    units: c.include.map(buildEntry).filter(Boolean),
})).filter((c) => c.units.length > 0);

// The highest value of each stat across the wiki. Bars are a share of these, so the same
// bar length means the same thing on every card.
export const UNIT_MAX = ["cost", "upkeep", "buildTime", "hp"].reduce((max, key) => {
    max[key] = CATEGORIES_WITH_UNITS.reduce(
        (top, c) => c.units.reduce((n, u) => (typeof u[key] === "number" && u[key] > n ? u[key] : n), top),
        0,
    );
    return max;
}, {});
