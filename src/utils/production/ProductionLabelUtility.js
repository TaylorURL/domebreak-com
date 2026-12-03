import {UNIT_ICON, unitLabel, UNITS, WARHEADS} from "../../models/worlds/World.js";
import {DEFAULT_BUILD_TIME, WARHEAD_ICON} from "../../constants/games/GameConstants.js";
import {haversine} from "../geo/GeodesicUtility.js";

// A build-queue item is a unit, or a warhead when kind is "ammo". Every screen reads its
// label, icon and build time from here so they always match.
export function prodLabel(it, iso) {
    return it.kind === "ammo" ? WARHEADS[it.type].name : unitLabel(it.type, iso);
}

export function prodIcon(it) {
    return it.kind === "ammo" ? WARHEAD_ICON[it.type] : UNIT_ICON[it.type];
}

export function prodTime(it) {
    return it.kind === "ammo" ? WARHEADS[it.type].prodTime : UNITS[it.type].buildTime || DEFAULT_BUILD_TIME;
}

// Seconds of work left on the item on the line, whole-second at 1x game speed.
export function prodEta(cur) {
    return cur ? Math.max(0, Math.ceil(prodTime(cur.item) * (1 - (cur.progress || 0)))) : 0;
}

// The nearest owned city to a queued unit. Null for warheads and for units sent to an
// air base, since neither has a map position.
export function prodSite(it, world, slot) {
    if (!it || it.kind === "ammo" || it.lng == null || it.lat == null) return null;
    let best = null,
        bd = Infinity;
    for (const c of world.cities) {
        if (c.slot !== slot || !c.alive) continue;
        const d = haversine(c.lng, c.lat, it.lng, it.lat);
        if (d < bd) {
            bd = d;
            best = c;
        }
    }
    return best?.name || null;
}

// The Space Command HQ and everything that needs it go under Space, whatever their kind.
const isSpace = (key, u) => key === "spacehq" || u.requiresUnit === "spacehq";

export function prodCategoryOf(key, u) {
    if (isSpace(key, u)) return "Space";
    if (u.kind === "industry") return "Industry";
    if (u.domain === "land") return "Army";
    if (u.domain === "sea") return "Naval";
    if (u.kind === "offense") return "Strike";
    if (u.kind === "defense") return "Air Defense";
    return "Support";
}

// Unit categories in tab order. "Munitions" holds warheads, not units, so the screen adds
// that tab itself.
export const PROD_CATEGORIES = ["Air Defense", "Strike", "Support", "Industry", "Army", "Naval", "Space"];

// Buildable units by category, cheapest first. Hidden units, such as aircraft that come
// with a base, are left out.
export function prodGroups() {
    const groups = {};
    for (const [key, u] of Object.entries(UNITS)) {
        if (u.hidden) continue;
        (groups[prodCategoryOf(key, u)] ||= []).push([key, u]);
    }
    for (const g of Object.values(groups)) g.sort(([, a], [, b]) => (a.cost || 0) - (b.cost || 0));
    return groups;
}
