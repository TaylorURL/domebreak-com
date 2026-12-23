// Which units would sit on top of each other on screen, so the map can show them as one badge with a count.
import {norm01} from "../math/MathUtility.js";

// Marks shrink a little far out, where they crowd. Coarse steps keep a zoom from restyling every one.
export function unitScaleAt(zoom) {
    const near = Math.round(norm01(zoom, 3.4, 5) * 5) / 5;
    return 0.84 + near * 0.16;
}

// The room one unit's plate takes on screen at full scale, in CSS px.
export const UNIT_ROOM_PX = 29;
// Units already grouped part a little later than they joined, so a badge doesn't flicker at the boundary.
const HOLD = 1.2;
// Two units on opposite faces of the globe can share a point on screen.
const FAR_SIDE_DEG = 40;

// The order sides stand in on a badge that holds more than one.
const SIDES = ["own", "command", "ally", "hostile", "peace"];

const degApart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// `items` are {id, side, x, y, lng, lat}, in screen px. `room` is one plate's width at the current scale and `held`
// maps a unit to the badge it was on last time. Returns lists of items, each at least two long.
export function groupByScreen(items, room, held) {
    const clusters = items.map((it) => ({
        x: it.x,
        y: it.y,
        lng: it.lng,
        lat: it.lat,
        sides: new Set([it.side]),
        of: [it],
    }));
    const together = (a, b) => {
        const key = held.get(a.of[0].id);
        return (key !== undefined && key === held.get(b.of[0].id) ? HOLD : 1) * room;
    };
    for (let merged = true; merged;) {
        merged = false;
        for (let i = 0; i < clusters.length; i++)
            for (let j = clusters.length - 1; j > i; j--) {
                const a = clusters[i];
                const b = clusters[j];
                const reach = together(a, b);
                if (Math.abs(a.y - b.y) >= reach) continue;
                if (Math.abs(a.x - b.x) >= (reach * (a.sides.size + b.sides.size)) / 2) continue;
                if (degApart(a.lng, b.lng) > FAR_SIDE_DEG || Math.abs(a.lat - b.lat) > FAR_SIDE_DEG) continue;
                const n = a.of.length + b.of.length;
                a.x = (a.x * a.of.length + b.x * b.of.length) / n;
                a.y = (a.y * a.of.length + b.y * b.of.length) / n;
                a.of.push(...b.of);
                for (const s of b.sides) a.sides.add(s);
                clusters.splice(j, 1);
                merged = true;
            }
    }
    return clusters.filter((c) => c.of.length > 1).map((c) => c.of);
}

// A group's members by side, in a fixed order: [{side, units}].
export function partsBySide(units, sideOf) {
    const by = new Map(SIDES.map((s) => [s, []]));
    for (const u of units) by.get(sideOf(u)).push(u);
    return [...by].filter(([, list]) => list.length).map(([side, list]) => ({side, units: list}));
}

// How far a badge `width` px wide steps aside to clear the selected unit, which always stands on its own spot.
export function stepAside(dx, dy, width, room, selectedRoom) {
    const need = (width + selectedRoom) / 2;
    if (Math.abs(dy) >= (room + selectedRoom) / 2 || Math.abs(dx) >= need) return 0;
    return Math.round((dx < 0 ? -need : need) - dx);
}
