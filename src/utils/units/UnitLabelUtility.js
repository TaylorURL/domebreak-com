import {UNITS} from "../../constants/units/UnitConstants.js";

// Generic, nation-agnostic display name per unit type.
export function unitLabel(type) {
    return UNITS[type].label;
}

export function armamentOf(type) {
    return type === "silo" ? "ICBM" : type === "launcher" ? "SICBM" : null;
}
