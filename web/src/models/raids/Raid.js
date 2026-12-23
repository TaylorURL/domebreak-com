// One raid: missiles in, batteries out, no drawing. The rules are the game's own (see
// stepCombat and stepInterceptors in the game's WorldTickPhases.js): a battery fires when a
// missile is inside its reach, each type fires once at each missile, then it reloads.
import {UNITS} from "@game/constants/units/UnitConstants.js";
import {
    CAPITAL_HP,
    CITY_HP,
    INTERCEPT_CAP,
    INTERCEPT_KILL_RADIUS_KM,
    INTERCEPTOR_SPEED,
    MIN_SEP,
    MISSILE_SPEED,
} from "@game/constants/games/GameConstants.js";
import {bearing, geoDest, haversine, interpGC} from "@game/utils/geo/GeodesicUtility.js";
import {RAID, RAID_CITIES, RAID_DAMAGE} from "../../constants/raids/RaidConstants.js";

// Batteries keep further apart than the game's rule asks, so each one can be told from the next.
const BATTERY_GAP_KM = MIN_SEP * 2;
// Compass bearing from the coast toward the interior.
const INLAND = 290;
const SEARCH_STEP_KM = 5;
const SEARCH_KM = 400;

// Small seeded generator, so a demonstration always plays the same way.
function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle(list, rand) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

// Every city gets one missile, then the rest are dealt out up to the limit per city.
function dealTargets(rand) {
    const counts = RAID_CITIES.map(() => 1);
    let left = RAID.missiles - counts.length;
    while (left > 0) {
        const i = Math.floor(rand() * counts.length);
        if (counts[i] >= RAID.maxPerCity) continue;
        counts[i] += 1;
        left -= 1;
    }
    return shuffle(
        counts.flatMap((n, i) => Array(n).fill(i)),
        rand,
    );
}

export function createRaid(seed) {
    const rand = randomFrom(seed);
    const cities = RAID_CITIES.map((c) => {
        const maxHP = c.id === "washington" ? CAPITAL_HP : CITY_HP;
        return {...c, hp: maxHP, maxHP, inbound: 0};
    });
    let delay = 0;
    const missiles = dealTargets(rand).map((cityIndex, id) => {
        const city = cities[cityIndex];
        city.inbound += 1;
        const brg = RAID.bearingFrom + rand() * (RAID.bearingTo - RAID.bearingFrom);
        const [fromLng, fromLat] = geoDest(city.lng, city.lat, RAID.flightKm, brg);
        const missile = {
            id,
            cityIndex,
            fromLng,
            fromLat,
            toLng: city.lng,
            toLat: city.lat,
            dist: RAID.flightKm,
            // Behind the entry point by its delay, so the raid arrives in a line.
            travelled: RAID.enterAt * RAID.flightKm - delay * MISSILE_SPEED,
            progress: 0,
            lng: fromLng,
            lat: fromLat,
            alt: 0,
            tried: [],
            state: "waiting",
        };
        delay += RAID.spacing + (rand() - 0.5) * 2 * RAID.spacingJitter;
        return missile;
    });
    return {rand, time: 0, cities, missiles, batteries: [], interceptors: [], events: [], nextId: 1};
}

// The nearest point to the one asked for that is clear of every city and battery. `allowed` rules
// out points for any other reason.
function clearSite(raid, lng, lat, allowed) {
    const taken = [
        ...raid.cities.map((c) => ({lng: c.lng, lat: c.lat, gap: MIN_SEP})),
        ...raid.batteries.map((b) => ({lng: b.lng, lat: b.lat, gap: BATTERY_GAP_KM})),
    ];
    const isClear = (at) => taken.every((c) => haversine(at[0], at[1], c.lng, c.lat) >= c.gap - 0.01) && allowed(...at);
    if (isClear([lng, lat])) return [lng, lat];
    const crowd = taken.reduce((a, b) =>
        haversine(lng, lat, b.lng, b.lat) < haversine(lng, lat, a.lng, a.lat) ? b : a,
    );
    // Inland when the point is on the city's mark, where a direction would be an accident.
    const away =
        haversine(lng, lat, crowd.lng, crowd.lat) < MIN_SEP / 2 ? INLAND : bearing(crowd.lng, crowd.lat, lng, lat);
    for (let km = SEARCH_STEP_KM; km <= SEARCH_KM; km += SEARCH_STEP_KM) {
        for (let turn = 0; turn <= 180; turn += 15) {
            for (const side of turn ? [turn, -turn] : [0]) {
                const at = geoDest(lng, lat, km, away + side);
                if (isClear(at)) return at;
            }
        }
    }
    return [lng, lat];
}

// Adds a battery at the closest free point to the one asked for.
export function placeBattery(raid, type, lng, lat, allowed = () => true) {
    const def = UNITS[type];
    const at = clearSite(raid, lng, lat, allowed);
    const battery = {
        id: raid.nextId++,
        type,
        lng: at[0],
        lat: at[1],
        range: def.range,
        minRange: def.minRange || 0,
        odds: Math.min(INTERCEPT_CAP, def.intercept),
        reload: def.reload,
        cooldown: 0,
        shots: 0,
        kills: 0,
    };
    raid.batteries.push(battery);
    return battery;
}

function positionAt(m, progress) {
    return interpGC(m.fromLng, m.fromLat, m.toLng, m.toLat, progress);
}

// Where to steer to meet the missile, found by repeating a time-to-meet guess.
function leadPoint(it, m) {
    let tau = haversine(it.lng, it.lat, m.lng, m.lat) / INTERCEPTOR_SPEED;
    let aim = [m.lng, m.lat];
    for (let k = 0; k < 4; k++) {
        aim = positionAt(m, Math.min(1, m.progress + (MISSILE_SPEED * tau) / m.dist));
        tau = haversine(it.lng, it.lat, aim[0], aim[1]) / INTERCEPTOR_SPEED;
    }
    return aim;
}

function stepMissiles(raid, dt) {
    for (const m of raid.missiles) {
        if (m.state !== "waiting" && m.state !== "flying") continue;
        m.travelled += MISSILE_SPEED * dt;
        m.progress = Math.max(0, Math.min(1, m.travelled / m.dist));
        if (m.progress < RAID.enterAt) continue;
        m.state = "flying";
        [m.lng, m.lat] = positionAt(m, m.progress);
        m.alt = Math.sin(m.progress * Math.PI);
        for (const b of raid.batteries) {
            if (b.cooldown > 0 || m.tried.includes(b.type)) continue;
            const km = haversine(b.lng, b.lat, m.lng, m.lat);
            if (km > b.range || km < b.minRange) continue;
            m.tried.push(b.type);
            b.cooldown = b.reload;
            b.shots += 1;
            raid.interceptors.push({
                id: raid.nextId++,
                missile: m,
                battery: b,
                fromLng: b.lng,
                fromLat: b.lat,
                lng: b.lng,
                lat: b.lat,
                alt: 0,
                launchKm: Math.max(1, km),
                trail: [],
            });
        }
        if (m.progress >= 1) {
            m.state = "hit";
            const city = raid.cities[m.cityIndex];
            const stood = city.hp > 0;
            city.hp = Math.max(0, city.hp - RAID_DAMAGE);
            city.inbound -= 1;
            raid.events.push({type: "hit", city, fell: stood && city.hp === 0, lng: city.lng, lat: city.lat, alt: 0});
        }
    }
}

function stepInterceptors(raid, dt) {
    for (const it of raid.interceptors) {
        const m = it.missile;
        if (m.state !== "flying") {
            it.done = true;
            continue;
        }
        it.trail.push([it.lng, it.lat, it.alt]);
        const km = haversine(it.lng, it.lat, m.lng, m.lat);
        const step = INTERCEPTOR_SPEED * dt;
        it.alt = m.alt * Math.max(0, Math.min(1, 1 - km / it.launchKm));
        if (km <= Math.max(INTERCEPT_KILL_RADIUS_KM, step)) {
            it.done = true;
            const at = {lng: m.lng, lat: m.lat, alt: m.alt, battery: it.battery};
            if (raid.rand() < it.battery.odds) {
                m.state = "stopped";
                it.battery.kills += 1;
                raid.cities[m.cityIndex].inbound -= 1;
                raid.events.push({type: "stop", ...at});
            } else raid.events.push({type: "miss", ...at});
            continue;
        }
        const aim = leadPoint(it, m);
        const f = Math.min(1, step / (haversine(it.lng, it.lat, aim[0], aim[1]) || 1));
        it.lng += (aim[0] - it.lng) * f;
        it.lat += (aim[1] - it.lat) * f;
    }
    raid.interceptors = raid.interceptors.filter((it) => !it.done);
}

export function stepRaid(raid, dt) {
    raid.time += dt;
    for (const b of raid.batteries) b.cooldown = Math.max(0, b.cooldown - dt);
    stepMissiles(raid, dt);
    stepInterceptors(raid, dt);
}

export function isRaidOver(raid) {
    return raid.missiles.every((m) => m.state === "hit" || m.state === "stopped");
}

export function raidScore(raid) {
    const of = (state) => raid.missiles.filter((m) => m.state === state);
    const hits = of("hit");
    return {
        total: raid.missiles.length,
        stopped: of("stopped").length,
        hit: hits.length,
        // Got through without a single shot fired at them, and past one battery only.
        unshot: hits.filter((m) => !m.tried.length).length,
        single: hits.filter((m) => m.tried.length === 1).length,
        fallen: raid.cities.filter((c) => c.hp <= 0).map((c) => c.label),
    };
}
