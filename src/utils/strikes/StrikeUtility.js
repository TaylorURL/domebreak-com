import {
    airborne,
    alliedSlots,
    defenseMinRange,
    defenseRange,
    haversine,
    trackPoint,
    UNITS,
} from "../../models/worlds/World.js";

// Seconds of game time until a missile lands, or null when it carries no flight figures. The flight runs at a
// steady speed, so what is left of the distance says it all.
export function secondsToImpact(p) {
    const left = (p.dist * (1 - p.progress)) / p.speed;
    return Number.isFinite(left) && left >= 0 ? left : null;
}

// Whose missile or blast it is, for its color, as the player sees it.
export function sideOfSlot(slot, mySlot, relations) {
    if (slot === mySlot) return "own";
    return relations?.[slot] === "ally" ? "ally" : "hostile";
}

// How far ahead of the timeline's far end a strike can be before it waits there.
export const HORIZON_SEC = 120;

// Where a moment sits between now (0) and the far end (1). The last seconds get the most room, since that is
// when there is still something to decide.
export function timelinePosition(sec) {
    return Math.pow(Math.min(Math.max(sec, 0), HORIZON_SEC) / HORIZON_SEC, 0.6);
}

// The missiles the player can see, gathered by what they are aimed at: `inbound` at the player's own cities and
// units, `outbound` the player's own. Soonest first. Strikes between other nations are left out. An outbound
// strike at something the player can no longer see keeps to where it was last seen, or the spot it was aimed at.
export function strikesByTarget({projectiles, targets, mySlot, ownsPoint, sees, lastSeen}) {
    const groups = new Map();
    for (const p of projectiles) {
        const eta = secondsToImpact(p);
        if (eta == null) continue;
        const mine = p.slot === mySlot;
        const aimedAt = targets.get(p.targetId) || null;
        const target = aimedAt && mine && !sees(aimedAt) ? null : aimedAt;
        if (!mine && !(target ? target.slot === mySlot : ownsPoint(p.toLng, p.toLat))) continue;
        const lane = mine ? "outbound" : "inbound";
        const key = `${lane}:${p.targetId}`;
        const g = groups.get(key);
        if (g) {
            g.ids.push(p.id);
            g.eta = Math.min(g.eta, eta);
        } else {
            const at = target || (aimedAt && lastSeen(aimedAt.id));
            groups.set(key, {
                key,
                lane,
                target,
                unseen: !!aimedAt && !target,
                targetId: p.targetId,
                lng: at?.lng ?? p.toLng,
                lat: at?.lat ?? p.toLat,
                ids: [p.id],
                eta,
            });
        }
    }
    const all = [...groups.values()].sort((a, b) => a.eta - b.eta);
    return {inbound: all.filter((g) => g.lane === "inbound"), outbound: all.filter((g) => g.lane === "outbound")};
}

// The air defenses of the player and their allies that can fire: standing, and for aircraft in the air and not flying
// escort. The same ones stepCombat (WorldTickPhases.js) lets defend the player.
export function friendlyBatteries(w, mySlot) {
    const friends = new Set([mySlot, ...alliedSlots(w, mySlot)]);
    return w.units
        .filter(
            (u) =>
                friends.has(u.slot) &&
                u.hp > 0 &&
                UNITS[u.type].kind === "defense" &&
                airborne(u) &&
                u.mission?.role !== "leadershipEscort",
        )
        .map((u) => ({unit: u, lng: u.lng, lat: u.lat, km: defenseRange(w, u), minKm: defenseMinRange(w, u)}));
}

// How finely the rest of a flight is walked when asking who can reach it.
const PATH_STEPS = 24;

// The rest of a missile's flight as points {lng, lat, eta}, for canStop.
export function pathAhead(p) {
    const eta = secondsToImpact(p) ?? 0;
    return Array.from({length: PATH_STEPS + 1}, (_, i) => {
        const k = i / PATH_STEPS;
        const [lng, lat] = trackPoint(p, p.progress + (1 - p.progress) * k);
        return {lng, lat, eta: eta * k};
    });
}

const KM_PER_LAT = 110;

// Whether battery `b` still gets a shot at missile `p`, by stepCombat's rules: fighters can't touch a ballistic
// missile, each kind of battery but a gun fires at a missile once, and the missile has to pass through the
// battery's reach after it has reloaded. `path` is the missile's pathAhead.
export function canStop(b, p, path) {
    const {unit} = b;
    const def = UNITS[unit.type];
    if (p.homing || unit.slot === p.slot || (def.airSpeed && UNITS[p.type]?.ballistic)) return false;
    if (!def.gun && (p.tried?.includes(unit.id) || p.triedTypes?.includes(unit.type))) return false;
    return path.some((at) => {
        if (at.eta < (unit.cooldown || 0) || Math.abs(at.lat - b.lat) * KM_PER_LAT > b.km) return false;
        const km = haversine(b.lng, b.lat, at.lng, at.lat);
        return km <= b.km && km >= b.minKm;
    });
}
