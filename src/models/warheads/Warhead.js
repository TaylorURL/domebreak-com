import {UNITS} from "../../constants/units/UnitConstants.js";
import {WARHEAD_ORDER} from "../../constants/warheads/WarheadConstants.js";

// The warheads a launcher may load: its `ammo` list, or the full order. The strike UI, fire logic and
// setWarhead all check this, so no launcher shows or loads a payload it can't carry.
export function allowedAmmo(type) {
    return UNITS[type]?.ammo || WARHEAD_ORDER;
}
// A new launcher loads Standard, or its signature round when its `ammo` list leaves Standard out
// (the TEL, the hypersonic battery, the orbital platform).
export function initialWarhead(type) {
    const u = UNITS[type];
    if (!u?.warheads) return "standard";
    const allowed = allowedAmmo(type);
    if (allowed.includes("standard")) return "standard";
    return u.signature && allowed.includes(u.signature) ? u.signature : allowed[0];
}
// The launcher types that can fire a warhead, in unit order, for each munition card's "fires from" icons.
export function launchersForAmmo(key) {
    return Object.keys(UNITS).filter((t) => UNITS[t].warheads && allowedAmmo(t).includes(key));
}
