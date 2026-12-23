import {UNITS} from "../../models/worlds/World.js";
import {SOLID} from "./PoliticalTintUtility.js";

// Which plate a unit's color asks for. White is a transport with leaders aboard.
const SIDE_OF_COLOR = {[SOLID.mine]: "own", [SOLID.ally]: "ally", [SOLID.war]: "hostile", "#ffffff": "command"};
export const sideOfColor = (color) => SIDE_OF_COLOR[color] || "peace";

// Pixels a satellite rises per unit of def.orbitLift, so it looks in orbit, not on the map.
const ORBIT_LIFT_PX = 34;
export function orbitLiftOf(u) {
    const def = UNITS[u.type];
    return def.orbital ? Math.round((def.orbitLift || 1) * ORBIT_LIFT_PX) : 0;
}
