// A ship with `followId` keeps station around that ship, its guide, instead of taking sail orders.
// Only ids and points are stored on the unit, so the state saves and syncs as is.
import {FORMATION, UNITS} from "../../constants/games/GameConstants.js";
import {bearing, geoDest, haversine} from "../../utils/geo/GeodesicUtility.js";
import {isSea, seaRoute} from "../../utils/geo/SeaRouteUtility.js";

// Which screen bucket a hull rides in — the shape of a real task-group disposition.
export function stationRoleOf(type) {
    const def = UNITS[type];
    if (!def) return "screen";
    if (def.submarine) return "van"; // subs picket well ahead
    if (def.wing || def.capacity) return "hvu"; // carrier / amphib — the protected core
    if (def.range >= 3000 && def.kind === "offense") return "stern"; // battleship — heavies on the screen
    if (def.asw) return "screen"; // destroyer — the ASW picket screen
    if (def.kind === "defense") return "inner"; // cruiser — tight air-defense ring
    return "screen"; // everything else rides the screen
}

// The guide's course in compass degrees, from its facing marker, which stays set at anchor.
// A ship that has never moved faces north.
function headingOf(u) {
    if (u?.face) return bearing(u.lng, u.lat, u.face.lng, u.face.lat);
    return 0;
}

// Escorts alternate right and left of the bow and spread wider in pairs, making a V.
function fanBearing(k) {
    const j = k % FORMATION.wedgeStations;
    const side = j % 2 === 0 ? 1 : -1;
    const deg = Math.min(FORMATION.fanStartDeg + Math.floor(j / 2) * FORMATION.fanStepDeg, FORMATION.fanMaxDeg);
    return side * deg;
}

// Screen ring radius (km off the guide) for an escort hull, by its doctrinal role.
function screenRangeKm(type) {
    const role = stationRoleOf(type);
    if (role === "van") return FORMATION.subKm;
    if (role === "stern") return FORMATION.battleshipKm;
    if (role === "inner") return FORMATION.cruiserKm;
    return FORMATION.destroyerKm;
}

// Order escorts so the point of the wedge is doctrinally right: submarine pickets
// take the tip, then the ASW screen, heavies, and the air-defense ring innermost.
const SCREEN_ORDER = {van: 0, screen: 1, stern: 2, inner: 3};

// Pulls the station in toward the guide until it is on water, so it never lands inland.
function seaStation(u, km, brng) {
    const b = ((brng % 360) + 360) % 360;
    for (const frac of [1, 0.66, 0.4, 0.2]) {
        const [lng, lat] = geoDest(u.lng, u.lat, km * frac, b);
        if (isSea(lng, lat)) return {lng, lat};
    }
    return {lng: u.lng, lat: u.lat};
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Escorts fan out ahead and carriers or amphibs line up straight ahead. Sorting by role
// then id lets the host and every player get the same stations.
function computeStations(guide, followers) {
    const H = headingOf(guide);
    const stations = new Map();
    const screen = [],
        column = [];
    for (const f of followers) {
        const role = stationRoleOf(f.type);
        if (role === "hvu") column.push(f);
        else screen.push(f);
    }

    // The screening wedge ahead of the guide.
    screen.sort((a, b) => SCREEN_ORDER[stationRoleOf(a.type)] - SCREEN_ORDER[stationRoleOf(b.type)] || byId(a, b));
    screen.forEach((f, k) => {
        const range = screenRangeKm(f.type) + Math.floor(k / FORMATION.wedgeStations) * FORMATION.ringStepKm;
        stations.set(f.id, seaStation(guide, range, H + fanBearing(k)));
    });

    // Support hulls (carrier / amphib) hold a short column dead ahead of the guide.
    column
        .sort(byId)
        .forEach((f, i) => stations.set(f.id, seaStation(guide, FORMATION.columnKm + i * FORMATION.columnStepKm, H)));

    return stations;
}

// A cheap check so sea routing runs only when the straight line would cross land.
function directSea(a, b) {
    const dLng = ((b.lng - a.lng + 540) % 360) - 180;
    for (let i = 1; i <= 6; i++) {
        const f = i / 6;
        if (!isSea(a.lng + dLng * f, a.lat + (b.lat - a.lat) * f)) return false;
    }
    return true;
}

function plotStationRoute(u, station) {
    if (directSea(u, station)) return [station];
    const r = seaRoute(u.lng, u.lat, station.lng, station.lat);
    return r?.length ? r : [station];
}

// Like steamShip's waypoint walk, without a sail order. The caller sets facing, because
// followers face the guide's course rather than their station.
function advanceAlong(u, def, dt) {
    let stepKm = def.navalSpeed * dt;
    const route = u._fRoute;
    while (route && route.length) {
        const wp = route[0];
        const dx = ((wp.lng - u.lng + 540) % 360) - 180,
            dy = wp.lat - u.lat;
        const d = haversine(u.lng, u.lat, wp.lng, wp.lat);
        if (d <= stepKm || d < 1) {
            u.lng = wp.lng;
            u.lat = wp.lat;
            route.shift();
            stepKm -= d;
            if (!route.length) {
                u._fRoute = null;
                return;
            }
        } else {
            const f = stepKm / d;
            u.lng = ((u.lng + dx * f + 540) % 360) - 180;
            u.lat += dy * f;
            return;
        }
    }
}

function steamToStation(u, def, dt, station, guideHeading) {
    if (haversine(u.lng, u.lat, station.lng, station.lat) <= FORMATION.holdKm) {
        // On station: cut thrust.
        u._fRoute = null;
        u._fAnchor = null;
    } else {
        // Re-plot only when the station has moved past FORMATION.replotKm, so routing
        // doesn't run every tick.
        if (
            !u._fRoute?.length ||
            !u._fAnchor ||
            haversine(u._fAnchor.lng, u._fAnchor.lat, station.lng, station.lat) > FORMATION.replotKm
        ) {
            u._fRoute = plotStationRoute(u, station);
            u._fAnchor = {lng: station.lng, lat: station.lat};
        }
        advanceAlong(u, def, dt);
    }
    // Face the guide's course so the whole group points the same way.
    const [flng, flat] = geoDest(u.lng, u.lat, Math.max(6, def.navalSpeed), guideHeading);
    u.face = {lng: flng, lat: flat};
}

// Sever a follow order and drop its route cache — used on a dangling/dead guide and
// wherever a manual order supersedes formation control.
export function clearFollow(u) {
    u.followId = null;
    u._fRoute = null;
    u._fAnchor = null;
}

// The live guide a ship is stationed on, or null if it isn't following one.
export function formationGuideOf(w, u) {
    if (!u?.followId) return null;
    return w.units.find((x) => x.id === u.followId && x.hp > 0) || null;
}

// Guides have already moved this tick. If a guide is gone, changed sides or isn't a ship,
// its followers are let go.
export function stepFormations(w, dt, idx) {
    const guideOf = (id) => (idx ? idx.units.get(id) : w.units.find((x) => x.id === id));
    const groups = new Map();
    for (const u of w.units) {
        if (u.hp <= 0 || !u.followId) continue;
        if (!UNITS[u.type]?.navalSpeed) {
            clearFollow(u);
            continue;
        }
        const guide = guideOf(u.followId);
        if (!guide || guide.hp <= 0 || guide.slot !== u.slot || !UNITS[guide.type]?.navalSpeed) {
            clearFollow(u);
            continue;
        }
        let arr = groups.get(u.followId);
        if (!arr) groups.set(u.followId, (arr = []));
        arr.push(u);
    }
    for (const [guideId, followers] of groups) {
        const guide = guideOf(guideId);
        if (!guide) continue;
        const stations = computeStations(guide, followers);
        const gh = headingOf(guide);
        for (const f of followers) {
            const s = stations.get(f.id);
            if (s) steamToStation(f, UNITS[f.type], dt, s, gh);
        }
    }
}
