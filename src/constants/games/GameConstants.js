// One color per player for lists (lobby, chat, diplomacy, battle plans); slot 0, this player, is near-white.
// The map doesn't use these: it colors by relation (own white, ally blue, enemy red, neutral grey).
export const SLOT_COLOR = {
    0: "#e8e8e8",
    1: "#8686c1",
    2: "#886bb3",
    3: "#a4b36b",
    4: "#a1b3ce",
    5: "#b36b6b",
    6: "#6bb388",
    7: "#b3cea1",
    8: "#5b85ae",
    9: "#b36ba4",
    10: "#a1cec5",
    11: "#5baea0",
    12: "#6ba4b3",
    13: "#c5a1ce",
    14: "#6bb36b",
    15: "#c1869d",
};
export const MAX_SLOTS = 16;

// Slots past 15 get evenly spread hues at the same soft tone. Orange to yellow is swapped for blue,
// because at this tone those hues come out khaki and gold.
const COLOR_S = 32,
    COLOR_L = 64;
const GOLD_BAND = [20, 70];

export function colorForSlot(slot) {
    const hand = SLOT_COLOR[slot];
    if (hand) return hand;
    let hue = (slot * 137.508) % 360;
    if (hue >= GOLD_BAND[0] && hue < GOLD_BAND[1]) hue += 180;
    return `hsl(${hue.toFixed(1)}, ${COLOR_S}%, ${COLOR_L}%)`;
}

// Simulation speed multipliers, slowest → fastest. Shared by the HUD, settings, and hotkeys.
export const GAME_SPEEDS = [0.5, 1, 2, 4, 10];

// Opening camera framing: centers on the player's capital at a zoom fitting most
// of their nation, derived from the geographic span of their cities, then clamped.
export const START_CAM = {
    spanPad: 1.1, // grow the nation's span before fitting, so it isn't edge-to-edge
    padPx: 60, // pixel inset so the framed nation clears the HUD chrome
    maxZoom: 6.3, // cap the opening zoom so even a city-state keeps regional context
    bootMs: 6000, // failsafe: lift the loading veil after this even if the map never idles
};

// Map zoom limits (lower is further out). GameView passes `min` to keep play close in; the menu and
// lobby use `menuMin` so they can show the whole globe.
export const WORLD_ZOOM = {
    min: 3.54, // gameplay zoom-out floor
    menuMin: 1.1, // permissive floor for attract/lobby so their wide framing isn't clamped
    max: 7, // closest zoom-in allowed
};

// Keyboard (WASD) map-pan speed, in screen pixels per second.
export const PAN_PX_PER_SEC = 1500;

// How far north or south the camera can pan, in degrees. It stays inside the map data (85.05°) and away
// from the poles, where panning stutters.
export const PAN_LAT_LIMIT = 82;

export const START_POINTS = 500;
export const MISSILE_SPEED = 140;
export const INTERCEPTOR_SPEED = 520;
export const RADAR_RANGE_MULT = 2.5;
export const TERRITORY_RADIUS = 550;
export const MOVE_COST_FRAC = 0.25;
// Infantry or tanks within holdKm of an enemy city, with no enemy within contestKm, take its state after
// captureSec. Progress drops at decayPerSec otherwise; attacking the city speeds it up by assaultMult.
export const CAPTURE = {
    holdKm: 70,
    contestKm: 140,
    captureSec: 22,
    decayPerSec: 0.15,
    assaultMult: 2.6,
};
export const MIN_SEP = 45;
// City survivability: warhead damage subtracts from these; a city dies at 0.
export const CITY_HP = 100;
export const CAPITAL_HP = 140;
// Hard ceiling on any battery's interceptor hit probability, whatever its stat says.
export const INTERCEPT_CAP = 0.97;
// Terminal engagement envelope (km): an interceptor inside this resolves its kill roll.
export const INTERCEPT_KILL_RADIUS_KM = 50;
// Seconds a laser stays on its target before the hit is rolled: short, but long enough to see the beam.
export const LASER_DWELL_SEC = 0.18;
// Normalized climb-out altitude above which a based aircraft can fight and radiate.
export const AIRBORNE_ALT = 0.55;
// Fraction of build cost refunded when a unit is dismantled.
export const SCRAP_REFUND_FRAC = 0.5;
// Max distance (km) from open water at which a coastal structure may be sited.
export const COAST_KM = 60;
// Amphibious lift: transport embark/disembark range for ground units (km).
export const AMPHIB_LIFT_KM = 120;
// Ship formations (Formation.js): escorts form a V ahead of the lead ship, support ships a line. Distances
// are km from the lead ship; angles are degrees clockwise from its heading.
export const FORMATION = {
    holdKm: 3, // a ship this close to its spot stops steering
    replotKm: 8, // a ship this far off replans its route around land
    // Escorts alternate right and left, each pair wider by fanStepDeg, so they form a V. Ships past
    // wedgeStations go on an outer ring ringStepKm further out.
    fanStartDeg: 30,
    fanStepDeg: 24,
    fanMaxDeg: 140,
    wedgeStations: 8,
    ringStepKm: 24,
    // Screen ring radius by role (km from the guide).
    subKm: 84, // submarine pickets — farthest out, at the point of the wedge
    destroyerKm: 54, // ASW screen on the arms
    battleshipKm: 46, // heavies on the screen
    cruiserKm: 34, // air-defense ring, closest in
    // Support hulls (carrier / amphib that follow) ride a short column dead ahead.
    columnKm: 22,
    columnStepKm: 16,
};
// Stat fallbacks for unit types that omit a field (and legacy-save projectiles).
export const DEFAULT_BUILD_TIME = 10,
    DEFAULT_RELOAD = 3,
    DEFAULT_HIT_PROB = 0.8;
// Effective GDP ($T) assumed for nations missing from the GDP_T table.
export const GDP_FALLBACK_T = 0.5;

// Income (incomeOf in WorldQueries.js) is base + coef × √GDP × share of economy left + industry.
// Nations with no GDP figure get a flat amount plus a bonus per city left.
export const ECONOMY = {
    incomeBase: 1.5,
    incomeGdpCoef: 4,
    fallbackBase: 2,
    fallbackPerCity: 0.6,
    aiUpkeepMult: 0.5, // AI nations pay half the unit upkeep a human does
};

// A nation can run `base` industry buildings plus one per `popPer` living people, up to `max`. Bombing
// cities lowers their population, and so their limit.
export const INDUSTRY = {
    base: 12,
    popPer: 20e6,
    max: 48,
};

// Cities grow faster when healthy and when their nation's GDP is above where it started (clamped between
// gdpGrowthFloor and gdpGrowthCap), up to a multiple of their starting population.
export const POPULATION = {
    growthPerSec: 0.0009, // fractional pop growth per game-second at full vitality
    growthCapMult: 2.0, // pop ceiling as a multiple of starting pop (1.0 disables growth)
    gdpGrowthFloor: 0.25, // prosperity multiplier floor — even a dead economy trickles
    gdpGrowthCap: 1.5, // prosperity ceiling as industry lifts GDP past its baseline
};

// A damaged city rebuilds while its owner is alive and hasn't just surrendered (hasSurrendered in
// WorldQueries.js). A destroyed city never rebuilds.
export const CITY_REGEN = {
    hpFracPerSec: 0.0015, // fraction of maxHp restored per game-second
};

// AI settings are in AITuningConstants.js.

// Goals in the Objectives menu (Objectives.js): how many of each building to have, and the share of the
// nation's land its radar must cover (radarLandCover).
export const OBJECTIVES_TUNING = {
    bunkersRequired: 1,
    airstripsRequired: 2,
    radarLandCover: 0.8,
    factoriesRequired: 3,
    refineriesRequired: 2,
    samBatteriesRequired: 3,
    patriotsRequired: 2,
    thaadRequired: 2,
    aegisRequired: 1,
    silosRequired: 2,
    launchersRequired: 2,
};

// How AI wars start and end, how far-off nations slow down, and the player's win threshold. Rolls use the
// seeded rand(w), so the same seed and nation replay the same history.
export const DIPLOMACY = {
    // War/peace rhythm.
    thinkMin: 12,
    thinkSpan: 10, // seconds between a nation's diplomacy evaluations
    warRangeKm: 4200, // max capital-to-capital distance for a war to start
    maxWars: 2, // simultaneous wars a nation will sustain
    declareChance: 0.35, // odds per diplo tick an eligible nation opens a war
    playerGraceSec: 45, // opening window during which no nation may declare war
    wMin: 0.15,
    wMax: 8, // clamp on any single rival's selection weight
    surrenderThreshold: 0.35, // surrender (Defeat) below this surviving-city fraction
    minWarSec: 90, // minimum war duration before a white-peace offer
    peaceOfferChance: 0.06, // odds per diplo tick an AI offers white peace once past minWarSec
    playerPeaceCooldownSec: 240, // after sending a peace offer to a human (or being declined) an AI waits this long before offering again
    // Alliances (mutual-defense pacts).
    maxAllies: 2, // simultaneous alliances a nation will hold
    allyRangeKm: 4200, // max capital-to-capital distance to propose an alliance
    allyProposeChance: 0.05, // odds per diplo tick an eligible AI proposes an alliance
    allySharedEnemyW: 2, // extra proposal weight toward a candidate that shares an enemy
    playerAllianceCooldownSec: 240, // after proposing alliance to a human (or being declined) an AI waits this long before proposing again
    // Nations at war or within activeRangeKm of the player think at the normal rate; the rest think
    // slowly, to save work.
    activeRangeKm: 4200,
    idleThinkMin: 20,
    idleThinkSpan: 20,
    // Player victory: hold at least this share of surviving world population.
    dominationPopFrac: 0.5,
};

// At most `maxActive` nations take part in a match. Every other country is neutral: it never builds or
// fights, but can be taken.
export const NEUTRAL = {
    maxActive: 12, // hard cap on active (participating) nations in a match
    minActive: 2, // floor — you plus at least one rival
    defaultActive: 8, // singleplayer default active count
    scatterMinKm: 3000, // seeding target: greedy farthest-point keeps active capitals apart
    // Infantry or tanks holding a neutral city take its state after annexSec, without war, if one of their
    // own cities is within annexBorderKm. It uses the same distances as CAPTURE.
    annexBorderKm: 800, // a neutral city is annexable only if you hold a city within this range of it
    annexSec: 30, // hold time (game-seconds) to annex a bordering neutral state
};

// Each nation's leaders are `startTokens` tokens spread over its biggest cities, most in the capital.
// Leadership% is the share still alive; transports can fly them to the Leadership Bunker.
export const LEADERSHIP = {
    startTokens: 12, // leader tokens per nation (also the Leadership% denominator)
    leaderCities: 5, // how many of a nation's cities hold leadership (capital + top others)
    capitalShare: 0.4, // fraction of the pool seeded on the capital (rest spread by population)
    perPlane: 3, // tokens a transport carries per ferry trip
    loadSec: 4, // ground delay loading leaders at a city
    unloadSec: 4, // ground delay unloading at the bunker
    transportsPerAirstrip: 3, // concurrent ferry transports each airstrip flies
    launchGapSec: 2.5, // min seconds between successive takeoffs from ONE airstrip (queue, not all-at-once)
    escortsPerFerry: 2, // patrol fighters scrambled to escort each leadership ferry
    escortOffsetKm: 7, // formation stand-off the escorts hold off the ferry
    arriveKm: 12, // distance to count a ferry "arrived" at a waypoint
    commandFloor: 0.5, // national output multiplier at 0% Leadership (1.0 at 100%)
    // Only a direct hit from these warheads, or capture by infantry (Occupation.js), destroys the bunker.
    // A nation that loses all its leaders is out of the match (decapitationTick in WarResolution.js).
    bunkerKillWarheads: ["thermo", "thermomirv"],
};

// Stability (0–100) moves toward 100 minus penalties for lost people, extra wars, lost or hidden leaders
// and debt. It is only shown on the HUD and changes nothing else.
export const STABILITY = {
    easePerSec: 0.05, // fraction of the gap to target closed per game-second
    freeWars: 1, // simultaneous wars allowed before the "too many wars" penalty starts
    wPerWar: 12, // stability lost per war beyond freeWars
    wPopLoss: 60, // stability lost at total population loss (linear in fraction lost)
    wLeadLoss: 40, // stability lost at total leadership loss (linear in fraction lost)
    wBunkered: 10, // stability lost while leadership is fully sheltered (small, linear)
    wDeficit: 15, // flat stability lost while running a points deficit
    wDefeat: 30, // peak stability lost the instant a war is lost (see WarResolution.js)
    defeatSec: 17520, // game-seconds the Defeat penalty decays over — one in-game year
    // (HUD clock: 1 game-sec = 30 in-game min → 365·24·60/30 = 17520)
};

// Battle Planning — player-authored attack plans. Tuning for the plan solver, the
// auto-resupply cadence, and the globe preview.
export const BATTLE_PLAN = {
    maxPlans: 8, // cap on simultaneous plans a player may author
    defaultEngagementKm: 20000, // starts at the maximum, since warring nations are often over 12000 km apart
    minEngagementKm: 500, // slider floor
    maxEngagementKm: 20000, // slider ceiling — matches the silo's global reach (UnitConstants.js silo.range)
    engagementStepKm: 500, // slider granularity
    autoBuildIntervalSec: 4, // min game-seconds between auto-resupply queue actions per plan
    // Per-plan preview arc/target colors, cycled by plan index — chosen distinct
    // from the faction hues (white/red/blue/grey) so a plan never reads as a nation.
    planColors: ["#ffffff", "#c2c2c2", "#9ecbff", "#8f8f8f", "#c9b7d9", "#a9c9b8", "#d8a8b8", "#6f6f6f"],
    // What a plan can target. Plans pick unit types and these categories, never single units;
    // `city` (types: null) means enemy cities.
    targetCategories: [
        {id: "city", label: "Cities", types: null},
        {
            id: "strike",
            label: "Missile Platforms",
            types: ["silo", "launcher", "battleship", "hypersonicbty", "orbitalstrike", "sub-ssbn", "sub-ssn"],
        },
        {id: "airdef", label: "Air Defense", types: ["battery", "patriot", "thaad", "aegis", "cruiser", "destroyer"]},
        {id: "sensors", label: "Sensors", types: ["radar", "oth", "reconsat"]},
        {id: "airbases", label: "Airbases", types: ["airstrip", "carrier", "armybase"]},
        {
            id: "aircraft",
            label: "Aircraft",
            types: [
                "multirole",
                "strikefighter",
                "interceptor",
                "attack",
                "awacs",
                "helo",
                "transporthelo",
                "carrierfighter",
                "transport",
                "bomber",
            ],
        },
        {id: "command", label: "Command", types: ["bunker", "spacehq"]},
        {id: "ground", label: "Ground Forces", types: ["infantry", "artillery", "tank"]},
    ],
};

// Unit registry (UNITS, UNIT_ICON, unitLabel, armamentOf).
export * from "../units/UnitConstants.js";

// Radar ring colors for sensor types that get their own; other units use their nation's color.
export const RADAR_RING_COLORS = {
    oth: "#e8e8e8",
    radar: "#4fc3e8",
    space: "#b98cff",
    reconsat: "#b98cff",
};

// Warhead registry (WARHEADS, WARHEAD_ICON, WARHEAD_ORDER, AMMO_START, BLAST,
// MIRV_SPLIT_AT, FALLOUT, allowedAmmo, initialWarhead, launchersForAmmo).
export * from "../warheads/WarheadConstants.js";

// Sounds pan and fade by where they are on screen, and anything off screen is silent (spatialize() in
// useEventEffects.js).
export const AUDIO_SPATIAL = {
    edgeMargin: 0.08, // fraction of the viewport past each edge still audible before the hard cut to silence
    edgeGain: 0.55, // on-screen loudness at the far corner (0..1); dead-centre is 1.0
    minGain: 0.3, // floor under the radial rolloff so visible-but-edge cues stay present
};

export * from "../techs/TechConstants.js";

export * from "../aircraft/AircraftConstants.js";

// Real populations (2024). NewGame.js scales city figures so each nation's total matches; each state's
// share becomes its share of the economy.
export const REAL_POP = {
    US: 335e6,
    RU: 144e6,
    CN: 1411e6,
    IN: 1429e6,
    GB: 68e6,
    FR: 68e6,
    DE: 84e6,
    JP: 124e6,
    BR: 216e6,
    KR: 52e6,
    IR: 89e6,
    TR: 85e6,
    SA: 37e6,
    PK: 240e6,
    CA: 40e6,
    AU: 27e6,
    // Remaining members of the 30-nation great-power pool (see POWER_POOL).
    ID: 277e6,
    MX: 129e6,
    IT: 59e6,
    ES: 48e6,
    NL: 18e6,
    PL: 37e6,
    EG: 111e6,
    UA: 38e6,
    ZA: 60e6,
    TW: 23e6,
    SE: 10.5e6,
    AE: 9.9e6,
    IL: 9.8e6,
    NG: 223e6,
};
// Nominal GDP in $T (2024) — drives income weight between nations.
export const GDP_T = {
    US: 27.7,
    CN: 17.8,
    DE: 4.5,
    JP: 4.2,
    IN: 3.6,
    GB: 3.4,
    FR: 3.1,
    BR: 2.2,
    CA: 2.1,
    RU: 2.0,
    KR: 1.7,
    AU: 1.7,
    TR: 1.1,
    SA: 1.1,
    IR: 0.4,
    PK: 0.34,
    // Remaining members of the 30-nation great-power pool (see POWER_POOL).
    ID: 1.4,
    MX: 1.8,
    IT: 2.3,
    ES: 1.6,
    NL: 1.1,
    PL: 0.84,
    EG: 0.35,
    UA: 0.18,
    ZA: 0.38,
    TW: 0.79,
    SE: 0.6,
    AE: 0.55,
    IL: 0.55,
    NG: 0.25,
};
