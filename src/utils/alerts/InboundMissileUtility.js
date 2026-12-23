import {atWar} from "../../models/worlds/World.js";

// The hostile missiles the player can see that are aimed at something of theirs, soonest first, each with its
// target and the game seconds left.
export function inboundMissiles(w, mySlot) {
    const out = [];
    for (const p of w.projectiles) {
        if (p.slot === mySlot || !p.targetId || !p.speed) continue;
        if (!p.seenBy?.includes(mySlot) || !atWar(w, mySlot, p.slot)) continue;
        const target = w.cities.find((c) => c.id === p.targetId) || w.units.find((u) => u.id === p.targetId);
        if (target?.slot !== mySlot) continue;
        out.push({id: p.id, p, target, eta: Math.max(0, (p.dist - p.travelled) / p.speed)});
    }
    return out.sort((a, b) => a.eta - b.eta);
}
