// Finds where a HUD panel can stand: wholly on the screen and clear of everything already placed. Boxes are
// {left, top, width, height} in screen px.
const EDGE = 8;
const GAP = 6;
// Parts of one panel closer than this count as one box.
const JOIN = 14;

const overlaps = (a, b, slack = -1) =>
    a.left < b.left + b.width + slack &&
    b.left < a.left + a.width + slack &&
    a.top < b.top + b.height + slack &&
    b.top < a.top + a.height + slack;

export function unionBox(boxes) {
    const left = Math.min(...boxes.map((b) => b.left));
    const top = Math.min(...boxes.map((b) => b.top));
    return {
        left,
        top,
        width: Math.max(...boxes.map((b) => b.left + b.width)) - left,
        height: Math.max(...boxes.map((b) => b.top + b.height)) - top,
    };
}

// Merges boxes that touch or nearly touch, until none do.
export function joinBoxes(boxes) {
    const out = [];
    for (let box of boxes) {
        for (let i = 0; i < out.length;) {
            if (!overlaps(box, out[i], JOIN)) i++;
            else {
                box = unionBox([box, out.splice(i, 1)[0]]);
                i = 0;
            }
        }
        out.push(box);
    }
    return out;
}

// How far to move a panel made of `parts` to the nearest free spot, or null when it fits nowhere. An `upright` panel
// spans the screen, so it only moves up and down and may touch the edges.
export function nearestFit(parts, taken, screen, upright = false) {
    const box = unionBox(parts);
    const edge = upright ? 0 : EDGE;
    const lastLeft = screen.width - edge - box.width;
    const lastTop = screen.height - edge - box.height;
    if (lastTop < edge || (!upright && lastLeft < edge)) return null;
    const lefts = upright ? [box.left] : [box.left, edge, lastLeft];
    const tops = [box.top, edge, lastTop];
    for (const t of taken) {
        if (!upright) lefts.push(t.left + t.width + GAP, t.left - GAP - box.width);
        tops.push(t.top + t.height + GAP, t.top - GAP - box.height);
    }
    let best = null;
    let least = Infinity;
    for (const left of lefts) {
        if (!upright && (left < edge - 0.5 || left > lastLeft + 0.5)) continue;
        for (const top of tops) {
            if (top < edge - 0.5 || top > lastTop + 0.5) continue;
            const dx = left - box.left;
            const dy = top - box.top;
            const move = Math.abs(dx) + Math.abs(dy);
            if (move >= least) continue;
            if (parts.some((p) => taken.some((t) => overlaps({...p, left: p.left + dx, top: p.top + dy}, t)))) continue;
            least = move;
            best = [dx, dy];
        }
    }
    return best;
}
