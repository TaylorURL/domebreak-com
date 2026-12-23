// Sorts out unit badges that would lie on top of each other. Units of one side standing together share a badge
// with a count, and badges of different sides are pushed apart until each can be read.

// How close, as a share of a badge, two units of one side stand before they share it.
const MERGE_AT = 1;
// How far apart badges are pushed, a little over their width since a diamond is wider than a square.
// Shared ones stand further off, to leave room for the count.
const CLEAR_AT = 1.15;
const CLEAR_COUNT_AT = 1.6;
const PUSH_ROUNDS = 5;

// `pxPerDeg(lat)` is how many screen pixels one degree covers there. `badge` is a badge's width in pixels.
// Returns [{unit, members, dx, dy}], the selected unit always on top of its own group.
export function groupUnits(units, {pxPerDeg, badge, sideOf, selectedId}) {
    const leads = [];
    const ordered = [...units].sort((a, b) => (b.id === selectedId) - (a.id === selectedId));
    for (const unit of ordered) {
        const side = sideOf(unit);
        const lead = leads.find((g) => g.side === side && apart(g.unit, unit, pxPerDeg)[2] < badge * MERGE_AT);
        if (lead) lead.members.push(unit);
        else leads.push({unit, side, members: [unit], dx: 0, dy: 0});
    }
    const pairs = [];
    for (let i = 0; i < leads.length; i++)
        for (let j = i + 1; j < leads.length; j++) {
            const gap = apart(leads[i].unit, leads[j].unit, pxPerDeg);
            if (gap[2] >= badge * 2) continue;
            const shared = leads[i].members.length > 1 || leads[j].members.length > 1;
            pairs.push([leads[i], leads[j], gap, i + j, badge * (shared ? CLEAR_COUNT_AT : CLEAR_AT)]);
        }
    for (let round = 0; round < PUSH_ROUNDS && pairs.length; round++)
        for (const [a, b, [x, y], n, clear] of pairs) {
            let vx = x + b.dx - a.dx,
                vy = y + b.dy - a.dy;
            let d = Math.hypot(vx, vy);
            if (d >= clear) continue;
            if (d < 0.5) {
                vx = Math.cos(n);
                vy = Math.sin(n);
                d = 1;
            }
            const push = (clear - d) / 2 / d;
            a.dx -= vx * push;
            a.dy -= vy * push;
            b.dx += vx * push;
            b.dy += vy * push;
        }
    return leads.map((g) => ({
        unit: g.unit,
        members: g.members,
        dx: settled(g.dx, badge),
        dy: settled(g.dy, badge),
    }));
}

// Even pixels, and never far from where the unit really is.
const settled = (v, badge) => Math.round(Math.max(-badge, Math.min(badge, v)) / 2) * 2 || 0;

function apart(a, b, pxPerDeg) {
    const mid = (a.lat + b.lat) / 2;
    const k = pxPerDeg(mid);
    const y = (a.lat - b.lat) * k;
    if (Math.abs(y) > 80) return [0, y, Infinity];
    let turn = b.lng - a.lng;
    turn -= Math.round(turn / 360) * 360;
    const x = turn * Math.cos((mid * Math.PI) / 180) * k;
    return [x, y, Math.hypot(x, y)];
}
