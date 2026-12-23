// Builds each unit mark once as one flat picture: a plate whose outline says air, sea, ground, structure or
// orbit, whose color says whose it is, with the unit's icon on it. A marker then draws a single image.
import {UNIT_ICON, UNITS} from "../../constants/units/UnitConstants.js";

const PLATE = {
    ground: "M8 10H44V42H8Z",
    structure: "M10 8H42V37H46V45H6V37H10Z",
    air: "M8 44V25A18 18 0 0 1 44 25V44Z",
    sea: "M8 8H44V27A18 18 0 0 1 8 27Z",
    orbit: "M26 3L49 26L26 49L3 26Z",
};
// Where the icon sits on each plate: center x, center y and side, on the plate's 52-unit square.
const GLYPH = {
    ground: [26, 26, 33],
    structure: [26, 22.5, 29],
    air: [26, 29, 32],
    sea: [26, 23, 32],
    orbit: [26, 26, 28],
};
const INK = {
    own: {fill: "#2b64f0", edge: "#dbe7ff", glyph: "#ffffff"},
    ally: {fill: "#0f1c2e", edge: "#5fa8ff", glyph: "#9ecbff"},
    hostile: {fill: "#c43f37", edge: "#ffd6d2", glyph: "#ffffff"},
    peace: {fill: "#131c27", edge: "#8a9bae", glyph: "#c9d5e2"},
    // A transport with leaders aboard.
    command: {fill: "#f2f7ff", edge: "#3d76ff", glyph: "#2b64f0"},
};

export function plateOf(type) {
    const def = UNITS[type] || {};
    if (def.orbital) return "orbit";
    if (def.airSpeed) return "air";
    if (def.navalSpeed) return "sea";
    if (def.landSpeed) return "ground";
    return "structure";
}

const shapes = new Map(); // icon name -> promise of its drawing
const marks = new Map(); // type|side -> image address, once built
const waiting = new Map();

function loadShape(name) {
    let shape = shapes.get(name);
    if (!shape) {
        shape = fetch(`/icons/${name}.svg`)
            .then((r) => (r.ok ? r.text() : ""))
            .then((text) => {
                const doc = new DOMParser().parseFromString(text, "image/svg+xml");
                // Some icons sit in a group that scales them, so the whole drawing is kept and only its
                // own colors are dropped.
                for (const el of doc.querySelectorAll("[fill]"))
                    if (el !== doc.documentElement) el.removeAttribute("fill");
                return doc.documentElement.innerHTML;
            })
            .catch(() => "");
        shapes.set(name, shape);
    }
    return shape;
}

function compose(type, side, glyph) {
    const plate = plateOf(type);
    const ink = INK[side] || INK.peace;
    const [cx, cy, size] = GLYPH[plate];
    const scale = size / 512;
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="104" height="104" viewBox="0 0 52 52">` +
        `<path d="${PLATE[plate]}" fill="none" stroke="#05080c" stroke-width="7" stroke-linejoin="round" opacity=".7"/>` +
        `<path d="${PLATE[plate]}" fill="${ink.fill}" stroke="${ink.edge}" stroke-width="2.6" stroke-linejoin="round"/>` +
        `<g fill="${ink.glyph}" transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${scale})">${glyph}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// The finished mark, or null while its icon is still loading; `onReady` then runs once when it can be read.
export function unitMark(type, side, onReady) {
    const key = `${type}|${side}`;
    const done = marks.get(key);
    if (done) return done;
    if (onReady) {
        const list = waiting.get(key);
        if (list) list.add(onReady);
        else {
            waiting.set(key, new Set([onReady]));
            loadShape(UNIT_ICON[type]).then((glyph) => {
                marks.set(key, compose(type, side, glyph));
                const ready = waiting.get(key) || [];
                waiting.delete(key);
                for (const tell of ready) tell();
            });
        }
    }
    return null;
}
