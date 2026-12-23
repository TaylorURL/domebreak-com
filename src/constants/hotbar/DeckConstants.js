// The command deck's tabs and the units each one deals: the ones with a hotkey first. Every unit the player can build is on
// exactly one tab.
export const DECK_TABS = [
    {
        id: "defense",
        label: "Defense",
        types: ["battery", "patriot", "radar", "bunker", "cram", "aegis", "thaad", "oth", "laser"],
    },
    {id: "strike", label: "Strike", types: ["silo", "launcher", "hypersonicbty"]},
    {id: "air", label: "Air", types: ["airstrip", "reconsat", "spacehq", "orbitalstrike"]},
    {
        id: "sea",
        label: "Sea",
        types: ["destroyer", "cruiser", "amphib", "battleship", "sub-ssn", "sub-ssbn", "carrier"],
    },
    {id: "ground", label: "Ground", types: ["infantry", "mshorad", "tank", "artillery", "armybase"]},
    {id: "economy", label: "Economy", types: ["factory", "refinery", "port", "techpark"]},
];

export const deckTabOf = (type) => DECK_TABS.find((t) => t.types.includes(type))?.id ?? null;
