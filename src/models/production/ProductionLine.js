// A nation's production line: one queue for units and warheads, and the orders on it.
import {AMMO_START, WARHEADS} from "../../constants/games/GameConstants.js";
import {nationOf} from "../worlds/WorldState.js";

// Units and warheads share one queue that builds one item at a time, in order.
// Points are paid when an item is queued.
export function ensureProd(n) {
    if (!n.ammo) n.ammo = {...AMMO_START};
    if (!n.prod) {
        n.prod = {queue: [], current: null};
        // A nation carrying the ammo-only fields folds them into the unified line.
        if (n.ammoCur)
            n.prod.current = {
                item: {
                    kind: "ammo",
                    type: n.ammoCur.type,
                    paid: WARHEADS[n.ammoCur.type].prodCost,
                },
                progress: n.ammoCur.progress || 0,
            };
        if (n.ammoQ?.length) n.prod.queue = n.ammoQ.map((t) => ({kind: "ammo", type: t, paid: WARHEADS[t].prodCost}));
        n.ammoCur = null;
        n.ammoQ = [];
    }
}

// Ids count up per nation, so an order predicted on a player's screen gets the id the host gives it.
export function enqueue(n, item) {
    n.prod.lastId = (n.prod.lastId || 0) + 1;
    n.prod.queue.push({id: n.prod.lastId, ...item});
}

export function prodCount(n, kind, type) {
    if (!n.prod) return 0;
    const inCur = n.prod.current && n.prod.current.item.kind === kind && n.prod.current.item.type === type ? 1 : 0;
    return inCur + n.prod.queue.filter((it) => it.kind === kind && it.type === type).length;
}

export function queueAmmo(w, slot, type) {
    const n = nationOf(w, slot),
        wh = WARHEADS[type];
    if (!n || !wh) return {error: "Invalid order."};
    ensureProd(n);
    if (n.points < wh.prodCost) return {error: "Not enough points."};
    n.points -= wh.prodCost;
    enqueue(n, {kind: "ammo", type, paid: wh.prodCost});
    return {ok: true};
}

// index -1 cancels the item currently on the line (progress is lost); any other
// index cancels a queued item. Either way the points paid come back. `id` names the item, since the line may have
// moved on; items in older saves have none and go by index alone.
export function cancelProd(w, slot, index, id) {
    const n = nationOf(w, slot);
    if (!n) return {error: "Invalid order."};
    ensureProd(n);
    if (id != null) {
        const building = n.prod.current?.item.id === id;
        const place = n.prod.queue.findIndex((it) => it.id === id);
        if (!building && place < 0) return {error: "That order is already finished."};
        index = building ? -1 : place;
    }
    if (index === -1) {
        if (!n.prod.current) return {error: "Nothing is building."};
        n.points += n.prod.current.item.paid || 0;
        n.prod.current = null;
        return {ok: true};
    }
    if (index < 0 || index >= n.prod.queue.length) return {error: "Invalid order."};
    const it = n.prod.queue.splice(index, 1)[0];
    n.points += it.paid || 0;
    return {ok: true};
}
