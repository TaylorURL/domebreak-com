// Shared by the game map and the menu background so they color nations the same.
// The player's land is blue, allies pale blue and enemies red; everyone else stays unlit.
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {indexBy} from "../collections/CollectionUtility.js";

// Each relation has its own alpha, so one zoom curve can set the whole layer's opacity.
export const TINT = {
    mine: "rgba(61,118,255,0.23)",
    ally: "rgba(158,203,255,0.13)",
    war: "rgba(224,87,79,0.24)",
    peace: "rgba(158,180,215,0.06)",
    neutral: "rgba(4,8,16,0.3)",
    wiped: "rgba(4,6,11,0.6)",
};

// The national border under the same standing, brighter than the fill it encloses.
export const LINE = {
    mine: "#b9d0ff",
    ally: "#5fa8ff",
    war: "#e0574f",
    peace: "#8492a8",
    neutral: "#46546b",
    wiped: "#2a3444",
};

// The same standings as opaque colours, for the overlays that carry their own
// opacity curve: the captured-province recolor and the diplomacy filter.
export const SOLID = {
    mine: "#3d76ff",
    ally: "#9ecbff",
    war: "#e0574f",
    peace: "#8492a8",
    neutral: "#46546b",
    wiped: "#1a212d",
};

// Neutral and knocked-out land, named on their own because they are also the fallbacks.
export const NEUTRAL_TINT = TINT.neutral;
export const NEUTRAL_LINE = LINE.neutral;
export const WIPEOUT_TINT = TINT.wiped;
export const WIPEOUT_LINE = LINE.wiped;

// The TINT/LINE key for a nation as seen by the map's player. Knocked-out nations are
// always "wiped".
export function standingKey(n, mySlot, me) {
    if (n.slot === mySlot) return "mine";
    if (n.wipedOut) return "wiped";
    if (n.active === false) return "neutral";
    const rel = me?.relations?.[n.slot];
    if (rel === "war") return "war";
    if (rel === "ally") return "ally";
    return "peace";
}

// A country fully taken by one power (`conquered`) is colored like the conqueror's own
// land, including provinces with no city.
export function buildPoliticalTint({nations = [], mySlot, conquered} = {}) {
    const me = nations.find((n) => n.slot === mySlot);
    const line = [],
        tint = [];
    const done = new Set(); // gids already assigned (conquered wins, drawn once)
    const keyByGid = new Map();
    for (const n of nations) {
        const gid = toGid3(n.iso);
        if (gid) keyByGid.set(gid, standingKey(n, mySlot, me));
    }
    if (conquered?.size)
        for (const [gid, ownerGid] of conquered) {
            const key = keyByGid.get(ownerGid);
            if (!key || done.has(gid)) continue;
            line.push(gid, LINE[key]);
            tint.push(gid, TINT[key]);
            done.add(gid);
        }
    for (const [gid, key] of keyByGid) {
        if (done.has(gid)) continue;
        line.push(gid, LINE[key]);
        tint.push(gid, TINT[key]);
    }
    return {
        line: line.length ? ["match", ["get", "GID_0"], ...line, NEUTRAL_LINE] : NEUTRAL_LINE,
        tint: tint.length ? ["match", ["get", "GID_0"], ...tint, NEUTRAL_TINT] : NEUTRAL_TINT,
    };
}

// Where two bright borders meet, the higher one is drawn: the player's, then an enemy's, then an ally's.
const EDGE_ORDER = {mine: 3, war: 2, ally: 1};

// The borders worth lighting: the player's, enemies' and allies'. Everyone else keeps the plain line.
export function buildNationEdge({nations = [], mySlot, conquered} = {}) {
    const me = nations.find((n) => n.slot === mySlot);
    const keyByGid = new Map();
    for (const n of nations) {
        const gid = toGid3(n.iso);
        if (gid) keyByGid.set(gid, standingKey(n, mySlot, me));
    }
    for (const [gid, ownerGid] of conquered || [])
        if (keyByGid.has(ownerGid)) keyByGid.set(gid, keyByGid.get(ownerGid));
    const color = [],
        order = [],
        ids = [];
    for (const [gid, key] of keyByGid) {
        if (!EDGE_ORDER[key]) continue;
        color.push(gid, LINE[key]);
        order.push(gid, EDGE_ORDER[key]);
        ids.push(gid);
    }
    if (!ids.length) return {color: NEUTRAL_LINE, order: 0, ids};
    return {
        color: ["match", ["get", "GID_0"], ...color, NEUTRAL_LINE],
        order: ["match", ["get", "GID_0"], ...order, 0],
        ids,
    };
}

// One nation's land as a single opaque colour, for the overlays that carry
// their own opacity rather than reading it out of the ink.
export function standingInk(n, mySlot, me) {
    return SOLID[standingKey(n, mySlot, me)];
}

// A province is recolored when a foreign power holds most of its people. Conquests by a
// nation that is out of the match are dropped, or its color would stay on the map.
export function conquestOverlay({cities, nations, cityRegion, flags = {}}) {
    const prov = new Map(); // GID_1 -> Map(slot -> pop)
    const country = new Map(); // native GID_0 -> Set(owning slot)
    for (const c of cities) {
        if (!c.alive) continue;
        const gid1 = cityRegion[c.id];
        if (!gid1) continue;
        let m = prov.get(gid1);
        if (!m) prov.set(gid1, (m = new Map()));
        m.set(c.slot, (m.get(c.slot) || 0) + (c.pop || 1));
        const nativeGid = gid1.split(".")[0]; // "USA.5_1" -> "USA"
        let owners = country.get(nativeGid);
        if (!owners) country.set(nativeGid, (owners = new Set()));
        owners.add(c.slot);
    }

    const nationBySlot = indexBy(nations, (n) => n.slot);
    const holds = (slot) => {
        const n = nationBySlot.get(slot);
        return !!n && n.alive !== false && n.active !== false;
    };

    const conquered = new Map();
    for (const [nativeGid, owners] of country) {
        if (owners.size !== 1) continue;
        const slot = owners.values().next().value;
        if (!holds(slot)) continue; // its conqueror is gone — give the country back
        const ownerGid = toGid3(nationBySlot.get(slot)?.iso);
        if (ownerGid && ownerGid !== nativeGid) conquered.set(nativeGid, ownerGid);
    }

    const pairs = []; // gid1, color, ... for the fill match
    const lineIds = [];
    for (const [gid1, m] of prov) {
        const nativeGid = gid1.split(".")[0];
        if (conquered.has(nativeGid)) continue; // whole country -> base tint, not the overlay
        let owner = -1,
            bestPop = -1;
        for (const [slot, pop] of m)
            if (pop > bestPop) {
                bestPop = pop;
                owner = slot;
            }
        const n = nationBySlot.get(owner);
        if (!n || !holds(owner)) continue; // unheld conquest — falls back to the base tint
        const ownerGid = toGid3(n.iso);
        if (ownerGid && ownerGid !== nativeGid) {
            pairs.push(gid1, flags[ownerGid] || SOLID.neutral);
            lineIds.push(gid1);
        }
    }
    return {pairs, lineIds, conquered};
}
