// Finds where to draw a battery's token so that it hides no city, no name and no other token.
const STEP_PX = 3;
const FARTHEST_PX = 120;
// How many token widths a line can run before it stops looking like it belongs to its token.
const SHORT_LINE = 1.2;
const ANGLES = 32;

const nearestTo = (n, low, high) => Math.min(high, Math.max(low, n));

function touchesBox(x, y, r, box) {
    return Math.hypot(x - nearestTo(x, box.left, box.right), y - nearestTo(y, box.top, box.bottom)) < r;
}

// Whether the line from a site to its token crosses something other than what the site is in.
function isLineClear(x, y, px, py, circles, boxes) {
    const others = [
        ...circles.map((c) => (ax, ay) => Math.hypot(ax - c.x, ay - c.y) < c.r),
        ...boxes.map((b) => (ax, ay) => touchesBox(ax, ay, 1, b)),
    ].filter((covers) => !covers(x, y));
    const steps = Math.ceil(Math.hypot(px - x, py - y) / STEP_PX);
    for (let i = 1; i < steps; i++) {
        const [ax, ay] = [x + ((px - x) * i) / steps, y + ((py - y) * i) / steps];
        if (others.some((covers) => covers(ax, ay))) return false;
    }
    return true;
}

// `circles` are {x, y, r}, `boxes` are {left, right, top, bottom}, and `bounds` is the box a
// moved token has to stay in. A token that is already clear stays where it is. One whose line
// crosses something is only used when there is no other place. `isTidy` says the line is short
// and crosses nothing.
export function placeToken(x, y, r, {circles, boxes, bounds}) {
    const isClear = (px, py) =>
        circles.every((c) => Math.hypot(px - c.x, py - c.y) >= r + c.r) && !boxes.some((b) => touchesBox(px, py, r, b));
    const inBounds = (px, py) =>
        px >= bounds.left + r && px <= bounds.right - r && py >= bounds.top + r && py <= bounds.bottom - r;
    if (isClear(x, y)) return {at: [x, y], isTidy: true};
    let spare = null;
    for (let d = STEP_PX; d <= FARTHEST_PX; d += STEP_PX) {
        for (let i = 0; i <= ANGLES / 2; i++) {
            // Starts due west, toward the interior, and opens out both ways from there.
            for (const side of [1, -1]) {
                const a = Math.PI + (side * i * 2 * Math.PI) / ANGLES;
                const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
                if (!inBounds(px, py) || !isClear(px, py)) continue;
                if (isLineClear(x, y, px, py, circles, boxes)) return {at: [px, py], isTidy: d <= r * 2 * SHORT_LINE};
                spare ??= [px, py];
            }
        }
    }
    return {at: spare ?? [x, y], isTidy: false};
}
