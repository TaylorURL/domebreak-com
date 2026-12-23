// Finds where a HUD panel can stand: wholly on the screen and clear of everything already placed. Boxes are
// {left, top, width, height} in screen px.
const EDGE = 8;
const GAP = 6;

const overlaps = (a, b) =>
    a.left < b.left + b.width - 1 &&
    b.left < a.left + a.width - 1 &&
    a.top < b.top + b.height - 1 &&
    b.top < a.top + a.height - 1;

// The free spot nearest to where `box` is, or null when it fits nowhere. A `wide` box spans the screen, so it only
// moves up and down and may touch the edges.
export function nearestFit(box, taken, screen, wide = false) {
    const edge = wide ? 0 : EDGE;
    const lastLeft = screen.width - edge - box.width;
    const lastTop = screen.height - edge - box.height;
    if (lastTop < edge || (!wide && lastLeft < edge)) return null;
    const lefts = wide ? [box.left] : [box.left, edge, lastLeft];
    const tops = [box.top, edge, lastTop];
    for (const t of taken) {
        if (!wide) lefts.push(t.left + t.width + GAP, t.left - GAP - box.width);
        tops.push(t.top + t.height + GAP, t.top - GAP - box.height);
    }
    let best = null;
    let least = Infinity;
    for (const left of lefts)
        for (const top of tops) {
            if (!wide && (left < edge - 0.5 || left > lastLeft + 0.5)) continue;
            if (top < edge - 0.5 || top > lastTop + 0.5) continue;
            const move = Math.abs(left - box.left) + Math.abs(top - box.top);
            if (move >= least) continue;
            if (taken.some((t) => overlaps({...box, left, top}, t))) continue;
            least = move;
            best = {left, top};
        }
    return best;
}
