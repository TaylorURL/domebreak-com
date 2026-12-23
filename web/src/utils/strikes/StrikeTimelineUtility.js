// Works out the home page's attack from the game's own numbers: when each round is launched, when each battery can
// reach it, where the two meet and what a hit costs. It follows the firing rules in the game's stepCombat and
// stepInterceptors; only the outcome of each shot is chosen, since the game rolls for it.
import {
    CITY_HP,
    CITY_REGEN,
    INTERCEPT_CAP,
    INTERCEPT_KILL_RADIUS_KM,
    INTERCEPTOR_SPEED,
    RADAR_RANGE_MULT,
} from "@game/constants/games/GameConstants.js";
import {UNITS} from "@game/constants/units/UnitConstants.js";
import {FALLOUT, WARHEADS} from "@game/constants/warheads/WarheadConstants.js";
import {haversine, interpGC} from "@game/utils/geo/GeodesicUtility.js";
import {BATTERIES, RADAR, REPLY, SALVO, SATELLITE, TARGET} from "../../constants/strikes/StrikeSiteConstants.js";

const STEP_SEC = 1 / 30;
// How long after the hit the answering silo fires.
const REPLY_DELAY_SEC = 4;

const speedOf = ({unit, warhead}) => UNITS[unit].speed * (WARHEADS[warhead].speedMult ?? 1);

function buildRounds() {
    return SALVO.map((shot) => {
        const km = haversine(...shot.at, ...TARGET.at);
        const speed = speedOf(shot);
        // The salvo is timed to arrive together, so the farthest round leaves first.
        const lands = 0;
        return {
            ...shot,
            km,
            speed,
            name: WARHEADS[shot.warhead].name,
            damage: UNITS[shot.unit].damage * WARHEADS[shot.warhead].dmgMult,
            evasion: WARHEADS[shot.warhead].evasion ?? 0,
            launched: lands - km / speed,
            lands,
            flight: km / speed,
            ended: lands,
        };
    });
}

export function positionOf(round, time) {
    const f = Math.min(1, Math.max(0, ((time - round.launched) * round.speed) / round.km));
    return interpGC(...round.at, ...(round.to ?? TARGET.at), f);
}

/** The chance a battery stops a round, by the rule in stepCombat. */
export function chanceToStop(unit, evasion = 0) {
    const base = Math.min(INTERCEPT_CAP, UNITS[unit].intercept);
    return Math.max(base * (1 - INTERCEPT_CAP), base - evasion);
}

// The game's leadInterceptPoint: guess the time to meet, look where the round will be, and guess again.
function meetingPoint(from, round, time) {
    let aim = positionOf(round, time);
    let wait = haversine(...from, ...aim) / INTERCEPTOR_SPEED;
    for (let i = 0; i < 4; i += 1) {
        aim = positionOf(round, time + wait);
        wait = haversine(...from, ...aim) / INTERCEPTOR_SPEED;
    }
    return aim;
}

function fly(rounds) {
    const batteries = BATTERIES.map((battery) => ({
        ...battery,
        reach: UNITS[battery.unit].range * RADAR_RANGE_MULT,
        near: UNITS[battery.unit].minRange ?? 0,
        ready: -Infinity,
    }));
    const shots = [];
    const start = Math.min(...rounds.map((round) => round.launched));
    for (let time = start; time <= 0; time += STEP_SEC) {
        for (const round of rounds) {
            if (time < round.launched || time >= round.ended) continue;
            const at = positionOf(round, time);
            for (const battery of batteries) {
                if (time < battery.ready) continue;
                if (shots.some((shot) => shot.round === round.id && shot.unit === battery.unit)) continue;
                const km = haversine(...battery.at, ...at);
                if (km > battery.reach || km < battery.near) continue;
                battery.ready = time + UNITS[battery.unit].reload;
                shots.push({
                    unit: battery.unit,
                    round: round.id,
                    from: battery.at,
                    fired: time,
                    firedAtKm: km,
                    track: [battery.at],
                    ended: null,
                    hit: false,
                });
            }
        }
        for (const shot of shots) {
            if (shot.ended !== null) continue;
            const round = rounds.find(({id}) => id === shot.round);
            if (time >= round.ended) {
                shot.ended = time;
                continue;
            }
            const here = shot.track.at(-1);
            const target = positionOf(round, time);
            const reachKm = INTERCEPTOR_SPEED * STEP_SEC;
            if (haversine(...here, ...target) <= Math.max(INTERCEPT_KILL_RADIUS_KM, reachKm)) {
                shot.ended = time;
                shot.at = target;
                shot.hit = round.stops === shot.unit;
                if (shot.hit) {
                    round.ended = time;
                    round.endedAt = target;
                }
                continue;
            }
            const aim = meetingPoint(here, round, time);
            const f = Math.min(1, reachKm / (haversine(...here, ...aim) || 1));
            shot.track.push(interpGC(...here, ...aim, f));
        }
    }
    return {batteries, shots};
}

function build() {
    const rounds = buildRounds();
    const {batteries, shots} = fly(rounds);
    const reply = {...REPLY, to: SALVO[0].at, speed: speedOf(REPLY), launched: REPLY_DELAY_SEC};
    reply.km = haversine(...reply.at, ...reply.to);
    reply.flight = reply.km / reply.speed;
    reply.lands = reply.ended = reply.launched + reply.flight;
    reply.damage = UNITS[reply.unit].damage * WARHEADS[reply.warhead].dmgMult;

    const last = rounds.at(-1);
    const slipPast = (evasion) => BATTERIES.reduce((odds, {unit}) => odds * (1 - chanceToStop(unit, evasion)), 1);
    return {
        rounds,
        batteries,
        shots,
        reply,
        start: Math.min(...rounds.map((round) => round.launched)),
        end: reply.lands,
        cityHp: CITY_HP,
        cityLeft: CITY_HP - last.damage,
        rebuildSec: last.damage / (CITY_HP * CITY_REGEN.hpFracPerSec),
        falloutKm: FALLOUT.radiusKm,
        slipPast: {ballistic: slipPast(0), hypersonic: slipPast(WARHEADS.hgv.evasion)},
        radar: {...RADAR, km: UNITS[RADAR.unit].range, boost: RADAR_RANGE_MULT},
        satellite: {...SATELLITE, km: UNITS[SATELLITE.unit].radarKm, drift: UNITS[SATELLITE.unit].orbitSpeedDegPerSec},
        interceptorSpeed: INTERCEPTOR_SPEED,
        /** A point part of the way along a round's flight, from 0 at launch to 1 at impact. */
        pathPoint: (round, f) => interpGC(...round.at, ...(round.to ?? TARGET.at), f),
    };
}

export const STRIKE = build();

/** Seconds left, never showing zero before the moment itself. */
export const countdownText = (seconds) => clockText(Math.ceil(seconds - 1e-6));

/** Seconds as the clock shows them: 1:09. */
export function clockText(seconds) {
    const whole = Math.max(0, Math.round(Math.abs(seconds)));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
