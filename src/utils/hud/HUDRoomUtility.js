// Where each HUD panel may sit. The player's chosen spot is a wish: the bars, the command column and the panels at
// rest are reserved space, and a moved panel gives way to them.
import {HUD_SCALE_MIN} from "../../services/hud/HUDLayoutService.js";
import {clamp} from "../math/MathUtility.js";

// The gap a moved panel keeps from the screen edge and from everything else.
export const EDGE_MARGIN = 8;
const SCALE_STEP = 0.1;

const overlaps = (a, b, gap = 0) =>
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

// A panel's box on screen for an offset and scale, about its own transform origin ([0..1, 0..1]).
export function placedBox({home, origin}, {dx, dy, scale}) {
    return {
        x: home.x + dx + origin[0] * home.w * (1 - scale),
        y: home.y + dy + origin[1] * home.h * (1 - scale),
        w: home.w * scale,
        h: home.h * scale,
    };
}

// The free spot nearest to `box`, or null when nothing in `area` is clear. The nearest clear spot always touches
// the wished line or an obstacle's edge on each axis, so only those are tried.
function nearestFree(box, area, obstacles, gap) {
    const maxX = area.x + area.w - box.w;
    const maxY = area.y + area.h - box.h;
    if (maxX < area.x || maxY < area.y) return null;
    const x = clamp(box.x, area.x, maxX);
    const y = clamp(box.y, area.y, maxY);
    const inX = (v) => v >= area.x && v <= maxX;
    const inY = (v) => v >= area.y && v <= maxY;
    const xs = [x, ...obstacles.flatMap((o) => [o.x - box.w - gap, o.x + o.w + gap]).filter(inX)];
    const ys = [y, ...obstacles.flatMap((o) => [o.y - box.h - gap, o.y + o.h + gap]).filter(inY)];
    let best = null;
    let bestFar = Infinity;
    for (const px of xs)
        for (const py of ys) {
            const far = Math.hypot(px - box.x, py - box.y);
            const spot = {...box, x: px, y: py};
            // The hair of slack keeps a spot flush with an obstacle from counting as touching it.
            if (far < bestFar && !obstacles.some((o) => overlaps(spot, o, gap - 0.01))) {
                best = spot;
                bestFar = far;
            }
        }
    return best;
}

const atRest = (p) => p.wish.dx === 0 && p.wish.dy === 0 && p.wish.scale <= 1;

// `panels` are in screen order: {id, bar, column, home, origin, wish}. `fixed` is what never moves: the column, its
// head (all a column panel must clear) and the rest. Returns each panel's offset and scale, and how far the highest
// bar stands above where the bars rest.
export function settlePanels({panels, column, columnHead, fixed, view, barTop}) {
    const fits = {};
    const settle = (p, box, scale) => {
        const rest = placedBox(p, {dx: 0, dy: 0, scale});
        fits[p.id] = {dx: box.x - rest.x, dy: box.y - rest.y, scale};
        return box;
    };
    const inOrder = (list) => [...list.filter(atRest), ...list.filter((p) => !atRest(p))];

    const bars = [];
    for (const p of inOrder(panels.filter((q) => q.bar))) {
        const scale = Math.min(p.wish.scale, 1);
        const rest = placedBox(p, {dx: 0, dy: 0, scale});
        const top = Math.min(barTop, rest.y);
        const area = {x: rest.x, w: rest.w, y: top, h: view.h - top};
        const spot = atRest(p) ? rest : nearestFree({...rest, y: rest.y + p.wish.dy}, area, bars, 0);
        bars.push(settle(p, spot || rest, scale));
    }
    const restTop = Math.min(view.h, ...panels.filter((p) => p.bar).map((p) => p.home.y));
    const barsTop = Math.min(restTop, ...bars.map((b) => b.y));

    const taken = [...bars];
    const area = {x: EDGE_MARGIN, y: EDGE_MARGIN, w: view.w - 2 * EDGE_MARGIN, h: view.h - 2 * EDGE_MARGIN};
    for (const p of inOrder(panels.filter((q) => !q.bar))) {
        if (atRest(p)) {
            taken.push(settle(p, placedBox(p, p.wish), p.wish.scale));
            continue;
        }
        const obstacles = [...taken, ...fixed, p.column ? columnHead : column].filter((o) => o && o.w > 0 && o.h > 0);
        let spot = null;
        let scale = p.wish.scale;
        for (; !spot && scale >= HUD_SCALE_MIN - 0.001; scale -= SCALE_STEP) {
            spot = nearestFree(placedBox(p, {...p.wish, scale}), area, obstacles, EDGE_MARGIN);
            if (spot) settle(p, spot, scale);
        }
        // With no room anywhere it goes back to where it docks, which nothing else is allowed to take.
        taken.push(spot || settle(p, placedBox(p, {dx: 0, dy: 0, scale: 1}), 1));
    }
    return {fits, raise: Math.round(restTop - barsTop)};
}
