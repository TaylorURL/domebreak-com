// Where the home page's attack is set. Real places only: every distance and time is worked out from these and the
// game's own unit numbers in StrikeTimelineUtility.js. Denver's position is the game's (public/data/cities.json).

export const TARGET = {name: "Denver", at: [-104.986, 39.7411]};

// `stops` names the battery whose shot is shown hitting; the hypersonic round gets through.
export const SALVO = [
    {id: "ICBM 1", unit: "silo", warhead: "thermo", at: [89.8, 55.3], stops: "aegis"},
    {id: "ICBM 2", unit: "silo", warhead: "thermo", at: [60.0, 58.0], stops: "thaad"},
    {id: "HYP 3", unit: "hypersonicbty", warhead: "hgv", at: [158.4, 53.2], stops: null},
];

// In firing order, longest reach first.
export const BATTERIES = [
    {unit: "aegis", at: [-107.6, 46.6]},
    {unit: "thaad", at: [-101.9, 43.6]},
    {unit: "patriot", at: [-106.6, 41.7]},
    {unit: "battery", at: [-101.8, 40.6]},
];

export const RADAR = {unit: "radar", at: [-98.3, 48.7]};

// The satellite keeps its latitude and drifts east.
export const SATELLITE = {unit: "reconsat", at: [104, 57]};

export const REPLY = {unit: "silo", warhead: "thermo", at: [-101.3, 48.4]};
