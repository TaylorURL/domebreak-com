// The playable raid on the home page. Reach, odds and reload come from the game's own unit
// list; only the raid itself (which cities, how many missiles) is set here.
import {UNITS, UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {CAPITAL_HP, CITY_HP} from "@game/constants/games/GameConstants.js";
import {WARHEADS} from "@game/constants/warheads/WarheadConstants.js";

// One of each. The game lets a type fire once at each missile, so three different
// batteries are worth more than three alike.
export const RAID_BATTERIES = ["battery", "patriot", "thaad"].map((type, i) => ({
    type,
    hotkey: String(i + 1),
    icon: UNIT_ICON[type],
    label: UNITS[type].label,
    // The name without its last word, where a card is too narrow for both.
    short: UNITS[type].label.replace(/ Battery$/, ""),
    range: UNITS[type].range,
    minRange: UNITS[type].minRange || 0,
    odds: Math.round(UNITS[type].intercept * 100),
}));

export const RAID_CITIES = [
    {id: "boston", label: "Boston", lng: -71.06, lat: 42.36},
    {id: "new-york", label: "New York", lng: -74.0, lat: 40.72},
    {id: "washington", label: "Washington", lng: -77.04, lat: 38.9},
    {id: "raleigh", label: "Raleigh", lng: -78.64, lat: 35.82},
    {id: "jacksonville", label: "Jacksonville", lng: -81.66, lat: 30.33},
    {id: "miami", label: "Miami", lng: -80.19, lat: 25.77},
];

// Damage one missile does, and how many hits bring a city or the capital down.
export const RAID_DAMAGE = UNITS.silo.damage * WARHEADS.standard.dmgMult;
export const CITY_HITS = Math.ceil(CITY_HP / RAID_DAMAGE);
export const CAPITAL_HITS = Math.ceil(CAPITAL_HP / RAID_DAMAGE);

export const RAID = {
    missiles: 12,
    maxPerCity: 3,
    // Kilometers from launch to target, and the share of the flight already behind a missile
    // when it comes over the horizon.
    flightKm: 2600,
    enterAt: 0.44,
    // Seconds between one missile and the next.
    spacing: 1.5,
    spacingJitter: 0.5,
    // Compass bearings the raid comes from, seen from the target.
    bearingFrom: 38,
    bearingTo: 96,
    // Cities that may fall with the raid still counted as held.
    mayLose: 1,
};
