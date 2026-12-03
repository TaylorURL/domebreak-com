// The eight hotbar units, in order: keys 1-8 place them, and the Build drawer shows the same keys.
export const HOTBAR = [
    {type: "battery", short: "SAM"},
    {type: "patriot", short: "Patriot"},
    {type: "radar", short: "Radar"},
    {type: "factory", short: "Factory"},
    {type: "refinery", short: "Refinery"},
    {type: "bunker", short: "Bunker"},
    {type: "airstrip", short: "Airstrip"},
    {type: "silo", short: "Silo"},
];

// The 1-based key a unit type is bound to on the deck, or null when it has no
// slot. The Build drawer reads this to badge its tiles.
export function hotbarKeyOf(type) {
    const i = HOTBAR.findIndex((s) => s.type === type);
    return i < 0 ? null : i + 1;
}
