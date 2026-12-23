// The scripted war behind the headline. Times are in scene seconds and places are [lng, lat].

const OWN = 0;
const RIVAL = 1;

// Launch sites used more than once, so a salvo leaves from one place.
const RIVAL_WEST = [40.5, 53.9];
const RIVAL_NORTH = [40.3, 62.8];
const RIVAL_URALS = [59.9, 58.1];
const GRAND_FORKS = [-97.6, 47.9];
const MINOT = [-101.3, 48.4];

const NEW_YORK = [-74.0, 40.7];
const BOSTON = [-70.9, 42.35];
const WASHINGTON = [-77.0, 38.9];
const CHICAGO = [-87.6, 41.8];
const MIAMI = [-80.2, 25.8];
const HOUSTON = [-95.4, 29.8];

// `kill` names the battery that stops the missile, how far into its flight, and how long the
// interceptor climbs. A missile without one lands.
const MISSILES = [
    {
        slot: RIVAL,
        t0: 0,
        dur: 22,
        from: RIVAL_WEST,
        to: NEW_YORK,
        warhead: "standard",
        kill: {at: 0.84, battery: NEW_YORK, unit: "patriot", climb: 4.2},
    },
    {slot: OWN, t0: 0.8, dur: 23, from: GRAND_FORKS, to: RIVAL_WEST, warhead: "standard"},
    {
        slot: RIVAL,
        t0: 1.6,
        dur: 23,
        from: RIVAL_NORTH,
        to: BOSTON,
        warhead: "standard",
        kill: {at: 0.88, battery: BOSTON, unit: "aegis", climb: 4},
    },
    {
        slot: RIVAL,
        t0: 3.2,
        dur: 22,
        from: RIVAL_URALS,
        to: CHICAGO,
        warhead: "standard",
        kill: {at: 0.86, battery: CHICAGO, unit: "patriot", climb: 4},
    },
    {slot: OWN, t0: 5, dur: 24, from: MINOT, to: RIVAL_NORTH, warhead: "standard"},
    {
        slot: RIVAL,
        t0: 6.4,
        dur: 22,
        from: RIVAL_WEST,
        to: WASHINGTON,
        warhead: "thermo",
        kill: {at: 0.82, battery: WASHINGTON, unit: "thaad", climb: 5},
    },
    {slot: RIVAL, t0: 9, dur: 23, from: RIVAL_URALS, to: HOUSTON, warhead: "standard"},
    {
        slot: RIVAL,
        t0: 11.5,
        dur: 22,
        from: RIVAL_URALS,
        to: BOSTON,
        warhead: "standard",
        kill: {at: 0.83, battery: BOSTON, unit: "aegis", climb: 4.4},
    },
    {slot: OWN, t0: 13, dur: 23, from: GRAND_FORKS, to: RIVAL_URALS, warhead: "standard"},
    {
        slot: RIVAL,
        t0: 15,
        dur: 23,
        from: RIVAL_WEST,
        to: WASHINGTON,
        warhead: "standard",
        kill: {at: 0.85, battery: WASHINGTON, unit: "thaad", climb: 5},
    },
].map((m, i) => ({...m, id: i + 1}));

// The two stills under the scene: their size in px and the globe's circle on them. Phones and other
// upright windows get the tall one.
const WIDE_STILL = {width: 1440, height: 900, x: 1022, y: 603, radius: 605};
const TALL_STILL = {width: 430, height: 932, x: 262, y: 372, radius: 300};

// The circle as `object-fit: cover` leaves it, so the scene fades in exactly over its still.
function coverFrame(width, height) {
    const still = width < height ? TALL_STILL : WIDE_STILL;
    const scale = Math.max(width / still.width, height / still.height);
    return {
        x: 0.5 + ((still.x - still.width / 2) * scale) / width,
        y: 0.5 + ((still.y - still.height / 2) * scale) / height,
        radius: still.radius * scale,
    };
}

export const HERO_SHOT = {
    standing: {home: ["USA"], hostile: ["RUS"], ally: ["CAN", "GBR"]},
    camera: {lng: -68, lat: 51},
    // Its center as a share of the width and height, and its radius in px.
    frame: coverFrame,
    // Shorter than the script, so each wave launches while the last one is still in the air. It must stay longer
    // than any one flight.
    loop: 26,
    // The still under the scene was taken at this second, so the scene starts there.
    startAt: 18.7,
    missiles: MISSILES,
    sites: [
        {type: "patriot", at: NEW_YORK},
        {type: "aegis", at: BOSTON},
        {type: "thaad", at: WASHINGTON},
        {type: "patriot", at: CHICAGO},
        {type: "aegis", at: MIAMI},
        {type: "silo", at: GRAND_FORKS},
        {type: "silo", at: MINOT},
        {type: "radar", at: [-68.0, 46.7]},
    ],
};
