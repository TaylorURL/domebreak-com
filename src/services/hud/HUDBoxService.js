// Keeps every HUD box on screen and clear of the others. A moved panel asks for a place; this puts it in the
// nearest free one, and steps it aside while a sheet or card is open. What the player asked for is kept, so
// the panel goes back when the space is free again.
import {HUD_SCALE_MIN} from "./HUDLayoutService.js";

const EDGE = 8; // px a moved panel keeps from the screen edge
const GAP = 6; // px between two boxes
const SHARE = {left: 0, center: 0.5, right: 1};

const fixed = new Set();
const panels = new Set();
let frame = null;
let places = [];
const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => schedule());

function schedule() {
    if (frame == null)
        frame = requestAnimationFrame(() => {
            frame = null;
            settle();
        });
}

// Where an element sits before its own transform, so a box still sliding in is read at its final place.
function restingBox(el) {
    const p = el.offsetParent?.getBoundingClientRect() || {left: 0, top: 0};
    return {left: p.left + el.offsetLeft, top: p.top + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight};
}

const hits = (a, b, gap) =>
    a.left < b.left + b.w + gap &&
    a.left + a.w + gap > b.left &&
    a.top < b.top + b.h + gap &&
    a.top + a.h + gap > b.top;

const within = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

// The closest place for `box` that touches nothing in `taken`, or null. The closest free place always lies
// against an edge of the screen or of another box, so only those are tried.
function freeSpot(box, taken, wide) {
    const vw = window.innerWidth,
        vh = window.innerHeight;
    const m = wide ? 0 : EDGE;
    const left = within(box.left, m, vw - m - box.w),
        top = within(box.top, m, vh - m - box.h);
    const xs = wide ? [0] : [left, m, vw - m - box.w];
    const ys = [top, m, vh - m - box.h];
    for (const t of taken) {
        if (!wide) xs.push(t.left - GAP - box.w, t.left + t.w + GAP);
        ys.push(t.top - GAP - box.h, t.top + t.h + GAP);
    }
    let best = null,
        near = Infinity;
    for (const x of xs) {
        if (x < m || x + box.w > vw - m + 0.5) continue;
        for (const y of ys) {
            if (y < m || y + box.h > vh - m + 0.5) continue;
            const d = (x - left) ** 2 + (y - top) ** 2;
            if (d >= near) continue;
            const spot = {...box, left: x, top: y};
            if (taken.some((t) => hits(spot, t, GAP - 1))) continue;
            best = spot;
            near = d;
        }
    }
    return best;
}

function fit(panel, base, taken) {
    const {want, origin, wide} = panel;
    const vw = window.innerWidth;
    const top = wide ? Math.min(want.scale, Math.max(1, vw / wide)) : want.scale;
    let last = null;
    for (let s = top; s > HUD_SCALE_MIN - 0.001 || !last; s -= 0.05) {
        const w = wide ? vw : base.w * s,
            h = base.h * s;
        const box = {
            left: wide ? 0 : base.left + want.dx + origin[0] * base.w * (1 - s),
            top: base.top + want.dy + origin[1] * base.h * (1 - s),
            w,
            h,
            s,
        };
        // A panel nobody has touched stays exactly where the HUD docks it.
        if (panel.docked && !taken.some((t) => hits(box, t, 0))) return box;
        const spot = freeSpot(box, taken, wide);
        if (spot) return spot;
        last = {
            ...box,
            left: within(box.left, 0, vw - w),
            top: within(box.top, 0, window.innerHeight - h),
        };
    }
    return last;
}

function settle() {
    const taken = [];
    for (const el of fixed) {
        const b = restingBox(el);
        if (b.w && b.h) taken.push(b);
    }
    places = taken;
    // Docked panels first and the one in the player's hand last, so nothing jumps out of its way.
    const order = [...panels].sort((a, b) => a.held - b.held || b.docked - a.docked);
    const bases = order.map((p) => restingBox(p.el));
    order.forEach((p, i) => {
        const base = bases[i];
        if (!base.w || !base.h) return;
        const box = fit(p, base, taken);
        taken.push(box);
        p.shown = {
            scale: box.s,
            dx: p.wide ? 0 : box.left - base.left - p.origin[0] * base.w * (1 - box.s),
            dy: box.top - base.top - p.origin[1] * base.h * (1 - box.s),
        };
        p.box = box;
        p.el.style.transform = `translate(${p.shown.dx}px, ${p.shown.dy}px) scale(${p.shown.scale})`;
        // A full-width panel is laid out narrower or wider, so it still spans the screen at any size.
        if (p.wide) p.el.style.width = `${100 / p.shown.scale}%`;
    });
}

// Every box as it was last laid out, for what is drawn on the map and has to stay clear of them.
export const hudBoxes = () => places;

// Marks a box that never moves, such as the command bar or an open sheet. Pass it as a ref.
export function holdHUDBox(el) {
    if (!el) return undefined;
    fixed.add(el);
    watch?.observe(el);
    schedule();
    return () => {
        fixed.delete(el);
        watch?.unobserve(el);
        schedule();
    };
}

// Adds a movable panel. `origin` is the point it scales from, as shares of its width and height. `wide` marks a
// panel that spans the screen: the narrowest its content can be laid out, in px.
export function addHUDPanel(el, {origin, wide = 0}) {
    const panel = {el, origin, wide, want: {dx: 0, dy: 0, scale: 1}, docked: true, held: false, shown: null, box: null};
    panels.add(panel);
    watch?.observe(el);
    window.addEventListener("resize", schedule);
    return {
        place(want, held = false) {
            panel.want = want;
            panel.held = held;
            panel.docked = !want.dx && !want.dy && want.scale === 1;
            settle();
            return panel.shown;
        },
        shown: () => panel.shown,
        // Where a toolbar `w` by `h` px can stand: "above" or "below" the panel, clear of every other box when
        // it can be, or "inside" when the screen has no room on either side.
        toolbarSpot(w, h, side) {
            const {box} = panel;
            if (!box) return "above";
            const left = box.left + (box.w - w) * SHARE[side];
            const spots = [
                ["above", {left, top: box.top - h, w, h}],
                ["below", {left, top: box.top + box.h, w, h}],
            ].filter(([, b]) => b.top >= 0 && b.top + h <= window.innerHeight);
            const clear = spots.find(([, b]) => !places.some((t) => t !== box && hits(b, t, 0)));
            return (clear || spots[0] || ["inside"])[0];
        },
        // Moves the panel against its nearest screen edge, so panels never float in the middle of the map.
        toEdge() {
            const {left, top, w, h} = panel.box;
            const toRight = window.innerWidth - EDGE - left - w,
                toBottom = window.innerHeight - EDGE - top - h;
            const nearest = Math.min(top - EDGE, left - EDGE, toRight, toBottom);
            const at = {...panel.shown};
            if (nearest === top - EDGE) at.dy -= nearest;
            else if (nearest === toBottom) at.dy += nearest;
            else if (nearest === left - EDGE) at.dx -= nearest;
            else at.dx += nearest;
            return this.place(at);
        },
        remove() {
            panels.delete(panel);
            watch?.unobserve(el);
            window.removeEventListener("resize", schedule);
            schedule();
        },
    };
}
