// The one file the UI and network code import from. It builds the world and re-exports
// everything else, so callers never import the game modules directly.
import {AMMO_START, CAPITAL_HP, CITY_HP, START_POINTS, TECHS} from "../../constants/games/GameConstants.js";
import {colorForSlot} from "../../utils/styles/SlotColorUtility.js";
import {distributeLeadership} from "../leadership/Leadership.js";
import {DEFAULT_RULES, normalizeRules} from "../games/GameRules.js";

// The result is the whole game state as plain JSON data, which the tick changes in place.
export function createWorld(setup) {
    // A setup with no rules still gets the full default set.
    const rules = normalizeRules(setup.rules ?? DEFAULT_RULES);
    const startPoints = rules.startPoints ?? START_POINTS;
    const nations = setup.nations.map((n) => ({
        slot: n.slot,
        name: n.name,
        iso: n.iso,
        isAi: !!n.isAi,
        // Inactive nations are neutral: no AI turns, but they can be captured.
        // Active unless the setup says otherwise.
        active: n.active !== false,
        gdp: n.gdp || 0,
        color: colorForSlot(n.slot),
        points: startPoints,
        alive: true,
        relations: {},
        // Staggers each AI's first turn. The modulo keeps a high slot number from waiting
        // over a minute for its first turn.
        _ai: 2 + (n.slot % 20) * 0.3,
        // Every tech starts done, so every unit can be built from the start.
        // Techs only unlock units and have no other effect.
        research: {done: Object.keys(TECHS)},
        ammo: {...AMMO_START},
        prod: {queue: [], current: null},
        stability: 100, // 0 to 100, see Stability.js
    }));
    const cities = setup.cities.map((c) => ({
        id: c.id,
        slot: c.slot,
        name: c.name,
        state: c.state || "",
        region: c.region ?? null, // province, captured as a whole (see flipState in Occupation.js)
        cap: c.cap ? 1 : 0,
        pop: c.pop || 0,
        pop0: c.pop || 0, // starting population — growth ceiling baseline (see POPULATION)
        owner0: c.slot, // original owner — war-resolution reference ("occupied" ≡ slot !== owner0)
        econ: c.econ || 0,
        lng: c.lng,
        lat: c.lat,
        hp: c.cap ? CAPITAL_HP : CITY_HP,
        maxHp: c.cap ? CAPITAL_HP : CITY_HP,
        alive: true,
    }));
    // Seed national leadership: leader tokens onto each nation's capital(s), plus
    // the per-nation lead pool / command multiplier the economy and evac read.
    distributeLeadership(nations, cities);
    return {
        time: 0,
        speed: 1,
        paused: true, // a fresh world stays paused until play is pressed
        mySlot: setup.mySlot,
        seed: setup.seed || 1,
        rules,
        _r: (setup.seed || 1) >>> 0,
        _id: 0,
        nations,
        cities,
        units: [],
        projectiles: [],
        interceptors: [],
        effects: [],
        events: [],
        warPopups: [], // war results and offers waiting to pop up (see WarResolution.js)
        pendingPeace: [], // open white-peace offers: {from, to, t}
        pendingAlliance: [], // open alliance proposals: {from, to, t} — online clients drive their offer prompt off this
        // The player's battle plans. The tick never reads them; they live here only so
        // they are saved with the game.
        battlePlans: {plans: [], activeId: null},
        winnerSlot: null,
        over: false,
    };
}

// The rest of the engine's public API, sourced from the submodules that own it.
export {
    START_POINTS,
    MISSILE_SPEED,
    INTERCEPTOR_SPEED,
    RADAR_RANGE_MULT,
    TERRITORY_RADIUS,
    MOVE_COST_FRAC,
    MIN_SEP,
    INTERCEPT_CAP,
    SCRAP_REFUND_FRAC,
    COAST_KM,
    UNITS,
    UNIT_ICON,
    WARHEADS,
    FALLOUT,
    MIRV_SPLIT_AT,
    WARHEAD_ORDER,
    AMMO_START,
    TECHS,
    HANGAR_SPEC,
    PATROL_FIGHTER,
    PATROL_SIZES,
} from "../../constants/games/GameConstants.js";
export {allowedAmmo, initialWarhead, launchersForAmmo} from "../warheads/Warhead.js";
export {unitLabel, armamentOf} from "../../utils/units/UnitLabelUtility.js";
export {isAttacker} from "../units/Unit.js";

export {haversine} from "../../utils/geo/GeodesicUtility.js";

export {countryGidAt} from "../../utils/geo/CountryOwnerUtility.js";

export {
    airborne,
    atWar,
    hasSurrendered,
    vitalityOf,
    falloutIntensity,
    falloutProximity,
    falloutDoseAt,
    industryOutputOf,
    industryCountOf,
    industryPendingOf,
    industryCapOf,
    gdpOf,
    incomeOf,
    upkeepOf,
    netIncomeOf,
    populationOf,
    inTerritory,
    inOwnCountry,
    inControlledTerritory,
    isNeutralCity,
    neutralSlotSet,
    annexableBySlot,
    nearestAnnexTarget,
    hasAnnexTargets,
    radarRangeOf,
    radarLinked,
    sensorsOf,
    subSensorsOf,
    alliedSlots,
    sharedSensorsOf,
    sharedSubSensorsOf,
    unitVisibleTo,
    sensorsCover,
    sharedSensedBy,
    radarLandCoverage,
    defenseRange,
    defenseMinRange,
    placementBlocked,
    nationName,
    isActive,
} from "./WorldQueries.js";

export {OBJECTIVES, evaluateObjectives} from "../objectives/Objectives.js";

export {
    declareWar,
    makePeace,
    formAlliance,
    breakAlliance,
    queueUnit,
    unitLockReason,
    embark,
    disembark,
    moveUnit,
    setSail,
    setFollow,
    stopFollow,
    setMarch,
    stopSail,
    setPatrolSize,
    setAwacsPatrol,
    setStance,
    scrapUnit,
    commandAttack,
    hangarCount,
    queueAircraft,
    setWarhead,
} from "../production/Production.js";

export {cancelProd, ensureProd, prodCount, queueAmmo} from "../production/ProductionLine.js";

export {hangarCapOf} from "../aircraft/Aircraft.js";

export {formationGuideOf} from "../fleets/Formation.js";

export {shelterLeadership, releaseLeadership, leadershipStatus, leadershipPct} from "../leadership/Leadership.js";

export {trackPoint, leadInterceptPoint} from "../combat/Combat.js";

export {
    solvePlan,
    planPreview,
    planAttackerTypeOptions,
    planTargets,
    targetCategoryOf,
    liveTargetCounts,
    suggestEngagementKm,
    loadedWarhead,
    readBattlePlans,
    writeBattlePlans,
} from "../battle-plans/BattlePlan.js";

export {step, growCities, healCities, populationTrendOf} from "./WorldTick.js";

export {updateStability, stabilityStatus, stabilityBreakdown, stabilityTarget} from "../stability/Stability.js";

export {
    endWar,
    offerPeace,
    respondPeace,
    proposeAlliance,
    respondAlliance,
    dismissWarPopup,
} from "../diplomacy/WarResolution.js";
