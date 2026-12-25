// The script of the hero scene: its camera, its colors, who defends, and what flies when.

// The camera is centered in the hero's frame (see HeroCameraUtility.js), so the east
// coast stays in view at every window size. A slow drift keeps it moving.
export const CAM = {lng: -80, lat: 40, zoom: 4.05};
export const ZOOM_AMP = 0.09,
    ZOOM_PERIOD_S = 30;
export const LNG_AMP = 2.2,
    LNG_PERIOD_S = 46;
export const LAT_AMP = 0.9,
    LAT_PERIOD_S = 38;

// Literal colors, since MapLibre can't read CSS variables. Pale blue is only for sensor
// rings; everything else is grey.
export const SENSOR = "#9ecbff"; // --cyan: the coverage rings and the interceptors flying
export const DEFENDER = "#f4f4f4"; // --text: US units and the homeland's own cities
export const US_TINT = "#3f3f3f"; // homeland wash — light enough that terrain reads through
export const US_LINE = "#f4f4f4"; // --text: the national border
export const NEUTRAL_TINT = "#5e5e5e"; // --faint: nations colors.json has no entry for
export const NEUTRAL_LINE = "#1f1f1f"; // --line over black: their borders, one step down from the wash
export const BACKDROP_CITY = "#5e5e5e"; // --faint: every other nation's cities, unlit
export const CITY_HALO = "#f4f4f4"; // --text: ring around the homeland's own cities
// The US tint is a bit stronger than its neighbors'. Fixed values, since the zoom is fixed
// and MapLibre doesn't allow zoom inside a match.
export const US_TINT_OPACITY = 0.34;
export const TINT_OPACITY = 0.17;

// US defense sites. `t` is the game unit type, which sets the icon and ring; `at` is
// [lng, lat].
export const SITES = [
    {t: "silo", at: [-111.2, 47.5]}, // Malmstrom, MT
    {t: "silo", at: [-101.3, 48.4]}, // Minot, ND
    {t: "silo", at: [-104.8, 41.1]}, // F.E. Warren, WY
    {t: "radar", at: [-98.3, 48.7]}, // Cavalier, ND (early warning)
    {t: "radar", at: [-119.0, 39.5]}, // Nevada (early warning, west)
    {t: "thaad", at: [-77.0, 38.9]}, // Washington, DC
    {t: "patriot", at: [-74.0, 40.7]}, // New York
    {t: "aegis", at: [-70.9, 42.35]}, // Boston (coastal)
    {t: "patriot", at: [-84.4, 33.75]}, // Atlanta
    {t: "aegis", at: [-80.2, 25.8]}, // Miami (coastal)
    {t: "patriot", at: [-87.6, 41.8]}, // Chicago
    {t: "thaad", at: [-95.4, 29.8]}, // Houston
    {t: "thaad", at: [-105.0, 39.7]}, // Denver
    {t: "aegis", at: [-118.2, 34.0]}, // Los Angeles (coastal)
    {t: "aegis", at: [-122.3, 47.6]}, // Seattle (coastal)
    {t: "airstrip", at: [-97.5, 38.6]}, // interior air base
    {t: "carrier", at: [-72.5, 38.2]}, // carrier on the Atlantic picket
];

// Country labels; `w` sets label size. The US label is placed inside the frame, since
// the country's center sits under the page text at most widths.
export const LABELS = [
    {iso: "US", name: "United States", lng: -82, lat: 37.5, w: 1.8, mine: true, combat: true},
    {iso: "CA", name: "Canada", lng: -101, lat: 55, w: 1.4, combat: true},
    {iso: "MX", name: "Mexico", lng: -102, lat: 23.5, w: 1.2, combat: true},
    {iso: "CU", name: "Cuba", lng: -79, lat: 21.8, w: 0.8, combat: true},
];

// Incoming missiles. `kill` names the battery that stops it and when; with no `kill` it
// hits the ground. `p` sets the arc height; times are in scene seconds.
export const THREATS = [
    {
        t0: 0.3,
        from: [-155, 58],
        to: [-122.5, 37.7],
        dur: 7.6,
        w: "thermo",
        kill: {bat: [-122.5, 37.7], type: "aegis", at: 0.72, lead: 2.4},
    },
    {
        t0: 1.5,
        from: [-150, 62],
        to: [-122.3, 47.6],
        dur: 6.9,
        w: "standard",
        kill: {bat: [-122.3, 47.6], type: "aegis", at: 0.68, lead: 2.1},
    },
    {
        t0: 2.6,
        from: [-40, 60],
        to: [-74.0, 40.7],
        dur: 8.1,
        w: "hgv",
        p: "launcher",
        kill: {bat: [-74.0, 40.7], type: "patriot", at: 0.74, lead: 2.0},
    },
    {
        t0: 3.8,
        from: [-46, 52],
        to: [-70.9, 42.35],
        dur: 7.4,
        w: "standard",
        kill: {bat: [-70.9, 42.35], type: "aegis", at: 0.66, lead: 2.2},
    },
    {
        t0: 5.0,
        from: [-141, 31],
        to: [-118.2, 34.0],
        dur: 6.3,
        w: "cluster",
        kill: {bat: [-118.2, 34.0], type: "patriot", at: 0.7, lead: 2.1},
    },
    {
        t0: 6.3,
        from: [-158, 55],
        to: [-105.0, 39.7],
        dur: 8.7,
        w: "thermo",
        kill: {bat: [-105.0, 39.7], type: "thaad", at: 0.63, lead: 2.5},
    },
    {
        t0: 7.6,
        from: [-41, 55],
        to: [-77.0, 38.9],
        dur: 8.0,
        w: "thermo",
        kill: {bat: [-77.0, 38.9], type: "thaad", at: 0.73, lead: 2.4},
    },
    {
        t0: 8.9,
        from: [-150, 60],
        to: [-87.6, 41.8],
        dur: 8.4,
        w: "standard",
        kill: {bat: [-87.6, 41.8], type: "patriot", at: 0.66, lead: 2.1},
    },
    {t0: 10.3, from: [-135, 29], to: [-95.4, 29.8], dur: 7.0, w: "standard"}, // leaks — survivable burst near Houston
    {
        t0: 11.4,
        from: [-43, 58],
        to: [-84.4, 33.75],
        dur: 8.1,
        w: "hgv",
        p: "launcher",
        kill: {bat: [-84.4, 33.75], type: "patriot", at: 0.72, lead: 2.0},
    },
    {
        t0: 12.7,
        from: [-160, 56],
        to: [-80.2, 25.8],
        dur: 9.1,
        w: "standard",
        kill: {bat: [-80.2, 25.8], type: "aegis", at: 0.74, lead: 2.2},
    },
    {
        t0: 14.0,
        from: [-48, 50],
        to: [-74.0, 40.7],
        dur: 7.9,
        w: "cluster",
        kill: {bat: [-74.0, 40.7], type: "patriot", at: 0.64, lead: 2.1},
    },
    {
        t0: 15.4,
        from: [-152, 61],
        to: [-111.2, 40.8],
        dur: 8.2,
        w: "thermo",
        kill: {bat: [-105.0, 39.7], type: "thaad", at: 0.7, lead: 2.4},
    },
    {
        t0: 16.8,
        from: [-39, 57],
        to: [-71.1, 42.4],
        dur: 7.6,
        w: "standard",
        kill: {bat: [-70.9, 42.35], type: "aegis", at: 0.68, lead: 2.2},
    },
].map((th, i) => ({...th, id: i + 1, p: th.p || "silo"}));

// Fighters (the game's `interceptor` unit) flying slow oval patrols around their bases,
// with contrails drawn by SkyLayer.
export const PATROLS = [
    {base: [-97.5, 38.6], rx: 8.5, ry: 3.6, period: 33, phase: 0}, // airstrip CAP 1
    {base: [-97.5, 38.6], rx: 4.5, ry: 5.4, period: 26, phase: 2.3}, // airstrip CAP 2
    {base: [-72.5, 38.2], rx: 5.5, ry: 3.0, period: 29, phase: 1.1}, // carrier CAP
];
