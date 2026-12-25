// Aircraft settings: hangars, strikes, patrols, runways and flight phases.

// Hangar complement per base type — aircraft live as STOCK (counts), not units,
// until they launch. Caps double as the max you can restock to via production.
export const HANGAR_SPEC = {
    airstrip: {interceptor: 10, multirole: 10, attack: 15, transport: 20, awacs: 1, bomber: 6},
    carrier: {carrierfighter: 20, strikefighter: 10, awacs: 1},
    armybase: {helo: 6, transporthelo: 2},
};

// Air strikes: aircraft sent to attack fly to the target, fire, then return to base.
export const STRIKE = {
    a2aRangeKm: 170, // air-to-air missile launch range (target is an aircraft)
    loiterKm: 14, // hold radius while making passes on a ground/city target
    recoverKm: 14, // arrival distance at which a recovering aircraft stows into stock
    maxPasses: 3, // strike passes an aircraft makes before recovering
    reacquireKm: 700, // radius around the run-in a committed bomber re-targets within when its target dies
    escortsPerSortie: 2, // fighters launched to escort each bomber sortie
    bombersPerSortie: 2, // bombers launched per airstrip sortie
    sortieCooldownSec: 18, // min game-seconds between an airstrip's sorties
    // Auto-engage: how a Hostile aircraft/airbase picks a target when it has none,
    // and how long a Defensive unit remembers who last hit it before retaliating.
    reacquireSec: 1.5, // min gap between auto-acquire scans (cheap throttle)
    threatMemorySec: 8, // a Defensive unit retaliates against an attacker seen this recently
};
// Which aircraft type flies the defensive patrol from each base type.
export const PATROL_FIGHTER = {airstrip: "interceptor", carrier: "carrierfighter", armybase: "helo"};
// Selectable patrol strengths (aircraft the base keeps aloft); 0 stands it down.
export const PATROL_SIZES = [0, 2, 4];

// A patrol takes off, circles until low on fuel, then lands; the runway takes one plane at a time.
// PATROL_FUEL is the default time aloft in seconds; radar planes set a longer `patrolFuel`.
export const PATROL_FUEL = 45,
    LAUNCH_GAP = 3.5;
// Patrol orbit geometry (km): AWACS holds a wide ring; fighters stack in four
// staggered rings stepping outward so a multi-ship CAP doesn't stack up.
export const AWACS_ORBIT_KM = 330,
    FIGHTER_ORBIT_BASE_KM = 140,
    FIGHTER_ORBIT_STEP_KM = 45;
export const KM_PER_DEG = 111;
export const ROLL_KM = 35,
    CLIMB_KM = 95,
    APPROACH_KM = 210,
    ROLLOUT_KM = 42,
    HOLD_PAD = 50,
    AIRSTRIP_RUNWAY = 0.95;
// Helicopters need no runway. They circle their base at HELO_STATION_KM, moving round it at
// HELO_PATROL_RATE (rad/s); HELO_CLIMB_T is how long they take to rise or land (s).
export const HELO_STATION_KM = 95,
    HELO_PATROL_RATE = 0.08,
    HELO_CLIMB_T = 1.1;
export const TRAIL_DT = 0.4,
    TRAIL_LEN = 9;

// Flight settings for each phase in flyAircraft (Aircraft.js) and flyFerry (AircraftFerryFlight.js): takeoff,
// circling, lining up, final approach, landing, and leader transport flights.
export const FLIGHT = {
    // Climb-out (takeoff phase)
    ROLL_SPEED_MULT: 0.5, // ground-roll speed added atop half airSpeed while rolling
    ROLL_CLEAR_PAD_KM: 20, // roll distance past ROLL_KM before the runway clears
    TAKEOFF_VIS_KM: 8, // vis ramps to 1 over this many km of roll

    // Orbit-hold guidance (shared by the cruise and hold rings)
    ORBIT_BANK_RAD: 0.9, // max bank correction for radial error (rad)
    ORBIT_RADIAL_DIV: 80, // radial error divisor feeding the bank correction
    CRUISE_ALT_SLEW_T: 1.5, // altitude slew time constant while cruising/holding (s)
    HOLD_PATTERN_MAX: 2, // max aircraft already in the landing pattern before another may enter

    // Localizer intercept ("toFinal")
    LEAD_MIN_KM: 70,
    LEAD_MAX_KM: 160,
    LEAD_SPEED_TURN_MULT: 2.2,
    INTERCEPT_ALONG_KM: 40, // distance out where intercept control begins
    INTERCEPT_TURN_RAD: 1.1, // max cross-track turn angle during intercept (rad)
    INTERCEPT_CROSS_DIV: 40, // cross-track divisor feeding the intercept turn
    INTERCEPT_CAPTURE_CROSS_KM: 15, // cross-track tolerance to call the localizer captured
    INTERCEPT_CAPTURE_HDG_RAD: 0.9, // heading tolerance to call the localizer captured
    PATTERN_ENTRY_BACK_MULT: 1.6, // outbound leg distance, as a multiple of LEAD
    PATTERN_ENTRY_OFFSET_KM: 70, // lateral offset of the pattern-entry point

    // Final approach
    GO_AROUND_ALONG_KM: 10, // below this range, still off centerline → go around
    CROSS_CAPTURE_KM: 6, // on-centerline tolerance (go-around trigger and touchdown capture)
    // Big planes turn wide (~130 km vs ~60 km for a fighter) and could never meet the 6 km limits above,
    // circling forever. These widen the limits by turn radius; fighters keep the tight ones.
    CAPTURE_TURN_RADIUS_FRAC: 0.14, // cross-track tolerance as a fraction of turn radius
    // The same for lining up; kept close to the one above so a plane never starts final approach from too far off.
    INTERCEPT_CAPTURE_RADIUS_FRAC: 0.22,
    SHORT_FINAL_ALONG_KM: 35, // range at which the strip is claimed for landing
    FINAL_TURN_RAD: 0.6, // max cross-track turn angle on final (rad)
    FINAL_CROSS_DIV: 25, // cross-track divisor feeding the final turn
    FINAL_SPEED_MULT: 0.7, // throttled-back airspeed fraction on final
    GLIDE_SLOPE_FRAC: 0.85, // fraction of APPROACH_KM used as the glide-slope reference
    FINAL_ALT_SLEW_T: 1.2, // altitude slew time constant on final (s)
    TOUCHDOWN_ARRIVE_PAD_KM: 2, // range pad added to the per-tick travel when testing for touchdown
    TOUCHDOWN_ALT_CAP: 0.05, // altitude clamp the instant touchdown is called

    // Touchdown / rollout
    ROLLOUT_MIN_DECEL: 0.18, // deceleration floor so rollout speed never bottoms at zero early
    ROLLOUT_SPEED_MULT: 0.5, // half airSpeed scaled by decel during rollout
    ROLLOUT_VIS_FRAC: 0.85, // fraction of ROLLOUT_KM used as the vis fade-out reference

    // Leadership ferry (flyFerry) point-to-point flight
    FERRY_VIS_RAMP_T: 0.8, // vis ramps to 1 over this time constant (s)
    TRAIL_ALT_THRESHOLD: 0.02, // altitude above which a trail point is recorded
    FERRY_APPROACH_SPEED_MULT: 0.3, // speed floor fraction on approach to a waypoint
    FERRY_APPROACH_RANGE_DIV: 1.5, // range divisor easing speed down on approach
    FERRY_APPROACH_TURN_MULT: 3, // turn-rate multiplier tightening the ferry's turn on approach
};
