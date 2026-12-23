// Wiki data, built from the game's UnitConstants.js so the wiki always matches the game.
import {UNITS, UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {WARHEADS} from "@game/constants/warheads/WarheadConstants.js";
import {unitReach} from "../../utils/wiki/UnitReachUtility.js";

// `include` lists the units each section shows, in order. Units listed nowhere are
// hidden on purpose, since players can't get them yet.
export const CATEGORIES = [
    {
        id: "defense",
        label: "Missile Defense",
        blurb: "Interceptors, mobile and close-in guns, area defense, and directed energy: the layered shield.",
        include: ["battery", "mshorad", "cram", "patriot", "aegis", "thaad", "laser"],
    },
    {
        id: "offense",
        label: "Strike & Offense",
        blurb: "Ballistic missiles, hypersonics, and orbital bombardment.",
        include: ["launcher", "silo", "hypersonicbty", "orbitalstrike"],
    },
    {
        id: "sensors",
        label: "Sensors & Warning",
        blurb: "Radars and satellites that build the picture.",
        include: ["radar", "oth", "reconsat"],
    },
    {
        id: "naval",
        label: "Naval",
        blurb: "Surface fleet, amphibs, and the submarine leg of the triad.",
        include: ["cruiser", "destroyer", "battleship", "carrier", "amphib", "sub-ssn", "sub-ssbn"],
    },
    {
        id: "air",
        label: "Air Wing",
        blurb: "Fixed-wing and rotary aircraft flown from carriers, airstrips, and army bases.",
        include: [
            "interceptor",
            "multirole",
            "strikefighter",
            "carrierfighter",
            "attack",
            "bomber",
            "awacs",
            "transport",
            "helo",
            "transporthelo",
        ],
    },
    {
        id: "ground",
        label: "Ground Forces",
        blurb: "Infantry, armor, and artillery that seize and hold ground.",
        include: ["infantry", "tank", "artillery"],
    },
    {
        id: "command",
        label: "Command & Bases",
        blurb: "The buildings that anchor the war effort.",
        include: ["airstrip", "armybase", "bunker", "spacehq"],
    },
    {
        id: "industry",
        label: "Industry",
        blurb: "Non-combat economy. Every silo is paid for.",
        include: ["factory", "port", "refinery", "techpark"],
    },
];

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

// Human-friendly, unit-suffixed value used in the mini stats table. Numbers
// come straight from the sim so the wiki cannot round or invent a value.
function fmt(n, unit) {
    if (n == null) return null;
    const s = Number.isInteger(n) ? String(n) : String(n);
    return unit ? `${s} ${unit}` : s;
}

// A unit's stat rows, read from real game fields. Empty rows are dropped, so a card shows
// only stats that apply.
function buildStats(u) {
    const rows = [];

    // Weapon reach + payload — offensive platforms.
    if (u.range != null && u.damage != null) {
        rows.push(["Weapon range", fmt(u.range, "km")]);
        rows.push(["Damage", fmt(u.damage)]);
    }
    // Defensive engagement window — interceptors + area defense.
    if (u.range != null && u.intercept != null) {
        const rangeLabel = u.minRange ? `${u.minRange} to ${u.range} km` : fmt(u.range, "km");
        rows.push(["Engagement range", rangeLabel]);
        rows.push(["Intercept chance", `${Math.round(u.intercept * 100)}%`]);
        if (u.antiBallistic) rows.push(["Anti-ballistic", "Yes"]);
    }
    // Sensor-only platforms: radars, warnsats, reconsats.
    if (u.detect && u.intercept == null && u.damage == null) {
        rows.push(["Detection range", fmt(u.range, "km")]);
        rows.push(["Cues interceptors", u.warnOnly ? "No, warning only" : "Yes"]);
    }
    // Weapon cycle.
    if (u.reload != null) rows.push(["Reload", fmt(u.reload, "s")]);
    if (u.fireCost != null) rows.push(["Fire cost", fmt(u.fireCost)]);

    // Movement speed — a platform has at most one of these.
    if (u.airSpeed != null) rows.push(["Air speed", fmt(u.airSpeed, "km/s")]);
    if (u.navalSpeed != null) rows.push(["Cruise speed", fmt(u.navalSpeed, "km/s")]);
    if (u.landSpeed != null) rows.push(["Ground speed", fmt(u.landSpeed, "km/s")]);

    // Sensors carried by the platform itself.
    if (u.radarKm && !u.detect) rows.push(["Organic radar", fmt(u.radarKm, "km")]);
    if (u.sonarKm) rows.push(["ASW sonar", fmt(u.sonarKm, "km")]);

    // Deck guns, which fire on other ships only.
    if (u.surfaceKm && u.surfaceDamage) {
        rows.push(["Deck gun range", fmt(u.surfaceKm, "km")]);
        rows.push(["Deck gun damage", fmt(u.surfaceDamage)]);
    }
    if (u.sortieKm) rows.push(["Bomber range", fmt(u.sortieKm, "km")]);

    // Naval logistics.
    if (u.capacity) rows.push(["Embark capacity", `${u.capacity} ground units`]);

    // Stealth flag — submarine hulls only reveal to sonar.
    if (u.submarine) rows.push(["Stealth", "Submerged, invisible to radar"]);

    // Ground unit specials.
    if (u.capture) rows.push(["Can capture cities", "Yes"]);

    // Industry — income and GDP contribution.
    if (u.output != null) rows.push(["Income", `+${u.output} pts/s`]);
    if (u.gdpAdd != null) rows.push(["GDP", `+$${u.gdpAdd.toFixed(2)} T`]);
    if (u.coastal) rows.push(["Sited", "Coastal only"]);

    // Air wing carried by hangar-style buildings and carriers.
    if (Array.isArray(u.wing) && u.wing.length) {
        rows.push([
            "Fields the wing",
            u.wing
                .map((w) => UNITS[w]?.label)
                .filter(Boolean)
                .join(" · "),
        ]);
    }

    // Armament for warhead-picker platforms.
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
        reach: unitReach(id),
        // A hangar unit "deploys" its aircraft; a ground unit "requires" a base. Only the
        // one that applies is shown.
        deployedFrom,
        requiresUnit: requiresUnit || (requires ? requires : null),
        stats: buildStats(u),
    };
}

// Full ordered wiki roster — one entry per unit id, in the order declared on
// each category's `include` list. Categories with no reachable units drop out.
export const CATEGORIES_WITH_UNITS = CATEGORIES.map((c) => ({
    ...c,
    units: c.include.map(buildEntry).filter(Boolean),
})).filter((c) => c.units.length > 0);

export const UNIT_COUNT = CATEGORIES_WITH_UNITS.reduce((n, c) => n + c.units.length, 0);

// The highest value of each stat across the wiki. Bars are a share of these, so the same
// bar length means the same thing on every card.
export const UNIT_MAX = ["cost", "upkeep", "buildTime", "hp"].reduce((max, key) => {
    max[key] = CATEGORIES_WITH_UNITS.reduce(
        (top, c) => c.units.reduce((n, u) => (typeof u[key] === "number" && u[key] > n ? u[key] : n), top),
        0,
    );
    return max;
}, {});
