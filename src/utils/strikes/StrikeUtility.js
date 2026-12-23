import {alliedSlots, defenseRange, UNITS} from "../../models/worlds/World.js";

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
// units, `outbound` the player's own. Soonest first. Strikes between other nations are left out.
export function strikesByTarget({projectiles, targets, mySlot, ownsPoint}) {
    const groups = new Map();
    for (const p of projectiles) {
        const eta = secondsToImpact(p);
        if (eta == null) continue;
        const target = targets.get(p.targetId) || null;
        const mine = p.slot === mySlot;
        if (!mine && !(target ? target.slot === mySlot : ownsPoint(p.toLng, p.toLat))) continue;
        const lane = mine ? "outbound" : "inbound";
        const key = `${lane}:${p.targetId}`;
        const g = groups.get(key);
        if (g) {
            g.ids.push(p.id);
            g.eta = Math.min(g.eta, eta);
        } else {
            groups.set(key, {
                key,
                lane,
                target,
                targetId: p.targetId,
                lng: target?.lng ?? p.toLng,
                lat: target?.lat ?? p.toLat,
                ids: [p.id],
                eta,
            });
        }
    }
    const all = [...groups.values()].sort((a, b) => a.eta - b.eta);
    return {inbound: all.filter((g) => g.lane === "inbound"), outbound: all.filter((g) => g.lane === "outbound")};
}

// The working air defense batteries of the player and their allies, each with the distance it reaches.
export function friendlyBatteries(w, mySlot) {
    const friends = new Set([mySlot, ...alliedSlots(w, mySlot)]);
    return w.units
        .filter((u) => friends.has(u.slot) && u.hp > 0 && UNITS[u.type].kind === "defense")
        .map((u) => ({lng: u.lng, lat: u.lat, km: defenseRange(w, u)}));
}
