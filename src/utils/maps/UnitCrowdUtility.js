// Keeps unit tokens readable where many stand together: from far out, tokens of one owner that would cover each other
// become one with a count; the rest move apart by a few px.
const RAD = Math.PI / 180;
// Below this zoom crowded tokens are grouped; from here in, each one shows.
export const GROUP_ZOOM = 5;
// Marks closer than this share of a token's width are grouped, which leaves room for the count.
const GROUP_AT = 1.15;
// px between a token's edge and a city's center.
const CITY_CLEAR = 4;
const CLEAR = 0.96;
const PASSES = 14;

// The type most of them are; ties go to the first.
function leaderOf(members) {
    const count = new Map();
    for (const u of members) count.set(u.type, (count.get(u.type) || 0) + 1);
    return members.reduce((best, u) => (count.get(u.type) > count.get(best.type) ? u : best), members[0]);
}

// `size` is a token's width in px and `pxPerDeg(lat)` the map's scale there. `held`, the selected unit, is never
// grouped or moved, and `cities` are the dots to stand clear of. Returns the groups by the unit that stands for each,
// the ids they hide, and each token's shift.
export function crowdUnits(units, {zoom, size, pxPerDeg, held, cities = []}) {
    const groups = new Map();
    const hidden = new Set();
    const shifts = new Map();
    const offset = (a, b) => {
        const k = pxPerDeg(a.lat);
        let east = b.lng - a.lng;
        if (east > 180) east -= 360;
        else if (east < -180) east += 360;
        return [east * Math.cos(a.lat * RAD) * k, (a.lat - b.lat) * k];
    };
    // Marks of one owner join, nearest pair first, until none of them touch.
    const mark = (u, members, x, y) => ({u, members, x, y, scale: pxPerDeg(u.lat), reach: Math.hypot(x, y)});
    let marks = units.map((u) => mark(u, [u], 0, 0));
    if (zoom < GROUP_ZOOM)
        for (;;) {
            let pair = null;
            let least = size * GROUP_AT;
            for (let i = 0; i < marks.length; i++) {
                const a = marks[i];
                if (a.u.id === held) continue;
                for (let j = i + 1; j < marks.length; j++) {
                    const b = marks[j];
                    if (a.u.slot !== b.u.slot || b.u.id === held) continue;
                    // Too far north or south to be the nearest, before any trigonometry.
                    const rise = Math.abs(a.u.lat - b.u.lat);
                    if (rise > 20 || rise * a.scale > least + a.reach + b.reach) continue;
                    const [x, y] = offset(a.u, b.u);
                    const d = Math.hypot(x + b.x - a.x, y + b.y - a.y);
                    if (d < least) {
                        least = d;
                        pair = [a, b];
                    }
                }
            }
            if (!pair) break;
            const members = [...pair[0].members, ...pair[1].members];
            const lead = leaderOf(members);
            let x = 0;
            let y = 0;
            for (const m of members) {
                const d = offset(lead, m);
                x += d[0] / members.length;
                y += d[1] / members.length;
            }
            marks = marks.filter((m) => !pair.includes(m));
            marks.push(mark(lead, members, x, y));
        }
    for (const m of marks) {
        m.fromX = m.x;
        m.fromY = m.y;
        if (m.members.length < 2) continue;
        groups.set(m.u.id, m.members);
        for (const u of m.members) if (u !== m.u) hidden.add(u.id);
    }

    // A city's dot is held in place, and tokens move off it.
    const dots = cities.map((c) => ({u: c, x: 0, y: 0, dot: true}));
    const clearOf = (b) => (b.dot ? size * 0.5 + CITY_CLEAR : size * CLEAR);
    const near = [];
    const all = [...marks, ...dots];
    for (let i = 0; i < marks.length; i++)
        for (let j = i + 1; j < all.length; j++) {
            const rise = Math.abs(marks[i].u.lat - all[j].u.lat);
            if (rise > 20 || rise * marks[i].scale >= size * 4) continue;
            const [x, y] = offset(marks[i].u, all[j].u);
            if (Math.hypot(x, y) < size * 4) near.push([marks[i], all[j], x, y]);
        }
    const most = size * (zoom < GROUP_ZOOM ? 0.8 : 1.6);
    for (let pass = 0; pass < PASSES; pass++)
        for (const [a, b, x, y] of near) {
            let dx = x + b.x - a.x;
            let dy = y + b.y - a.y;
            let d = Math.hypot(dx, dy);
            const clear = clearOf(b);
            if (d >= clear) continue;
            if (d < 0.5) {
                const turn = marks.indexOf(b) * 2.4;
                [dx, dy, d] = [Math.cos(turn), Math.sin(turn), 1];
            }
            const push = (clear - d) / d / (a.u.id === held || b.u.id === held || b.dot ? 1 : 2);
            for (const [m, sign] of [
                [a, -1],
                [b, 1],
            ]) {
                if (m.dot || m.u.id === held) continue;
                m.x += dx * push * sign;
                m.y += dy * push * sign;
                const gone = Math.hypot(m.x - m.fromX, m.y - m.fromY);
                if (gone > most) {
                    m.x = m.fromX + ((m.x - m.fromX) * most) / gone;
                    m.y = m.fromY + ((m.y - m.fromY) * most) / gone;
                }
            }
        }
    for (const m of marks) if (Math.hypot(m.x, m.y) >= 1) shifts.set(m.u.id, [Math.round(m.x), Math.round(m.y)]);
    return {groups, hidden, shifts};
}
