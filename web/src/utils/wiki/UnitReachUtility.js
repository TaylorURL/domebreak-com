// What one unit's reach is and how to say it, worked out from the game's own figures. A unit
// can shoot, see, send aircraft or circle in orbit, and each is worded for what it does.
import {RADAR_RANGE_MULT} from "@game/constants/games/GameConstants.js";
import {UNITS} from "@game/constants/units/UnitConstants.js";

// Half the way around the Earth is about 20,015 km, so past this nothing is out of reach.
const NEARLY_ANYWHERE_KM = 20000;

const km = (n) => `${n.toLocaleString("en-US")} km`;

function weaponNote(u) {
    if (u.orbital)
        return `It circles the Earth along one latitude and can hit targets within ${km(u.range)} of the point below it.`;
    if (u.intercept != null) {
        const linked = km(u.range * RADAR_RANGE_MULT);
        const near = u.minRange ? ` It can't hit anything closer than ${km(u.minRange)}.` : "";
        if (u.radarKm) {
            // Aircraft can't reach a missile that comes down from space.
            const kills = u.airSpeed ? "missiles, but not ballistic ones," : "missiles";
            return `It stops ${kills} up to ${linked} away, because its own radar guides its shots.${near}`;
        }
        return `It stops missiles up to ${km(u.range)} away, or ${linked} when your radar covers it.${near}`;
    }
    if (u.targets === "land") return `It fires on land targets up to ${km(u.range)} away.`;
    if (u.range >= NEARLY_ANYWHERE_KM)
        return `It hits targets up to ${km(u.range)} away, which is nearly anywhere on Earth.`;
    if (u.airSpeed) return `It fires on ground and sea targets from up to ${km(u.range)} away.`;
    return `It hits targets up to ${km(u.range)} away.`;
}

function sensorNote(u) {
    const sees = u.radarKm || u.range;
    if (u.orbital)
        return `It circles the Earth along one latitude and its radar sees ${km(sees)} around the point below it.`;
    if (u.warnOnly) return `It spots launches up to ${km(sees)} away, but can't guide interceptors.`;
    return `Its radar sees ${km(sees)}.`;
}

// The base whose aircraft include this one and which sends them out itself.
function sortieBaseOf(id) {
    return Object.values(UNITS).find((u) => u.sortieKm && u.wing?.includes(id));
}

// `km` is the figure the globe draws, `minKm` the zone inside it that can't be hit.
export function unitReach(id) {
    const u = UNITS[id];
    const armed = u.intercept != null || u.damage != null;
    if (id === "bomber") {
        const base = sortieBaseOf(id);
        return {
            km: base.sortieKm,
            note: `It flies from an ${base.label} to targets up to ${km(base.sortieKm)} away and drops its bombs within ${km(u.range)} of them. ${sensorNote(u)}`,
        };
    }
    if (u.sortieKm) return {km: u.sortieKm, note: `It sends bombers to targets up to ${km(u.sortieKm)} away.`};
    if (armed) {
        const note = u.radarKm ? `${weaponNote(u)} ${sensorNote(u)}` : weaponNote(u);
        // A defender with its own radar is always linked to one, so it always has the longer range.
        const reach = u.intercept != null && u.radarKm ? u.range * RADAR_RANGE_MULT : u.range;
        return {km: reach, minKm: u.minRange || 0, orbit: !!u.orbital, note};
    }
    if (u.detect || u.radarKm) return {km: u.radarKm || u.range, orbit: !!u.orbital, note: sensorNote(u)};
    return null;
}
