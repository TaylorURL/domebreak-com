// Keeps unit tokens readable where many stand together: from far out, tokens of one owner that would cover each other
// become one with a count; the rest move apart by a few px.
const RAD = Math.PI / 180;
// Below this zoom crowded tokens are grouped; from here in, each one shows.
export const GROUP_ZOOM = 5;
// Centers closer than this share of a token's width are grouped.
const GROUP_AT = 0.72;
const CLEAR = 0.96;
const PASSES = 14;

// The type most of them are; ties go to the first.
function leaderOf(members) {
    const count = new Map();
    for (const u of members) count.set(u.type, (count.get(u.type) || 0) + 1);
    return members.reduce((best, u) => (count.get(u.type) > count.get(best.type) ? u : best), members[0]);
}

// `size` is a token's width in px and `pxPerDeg(lat)` the map's scale there. `held`, the selected unit, is never
// grouped or moved. Returns the groups by the unit that stands for each, the ids they hide, and each token's shift.
export function crowdUnits(units, {zoom, size, pxPerDeg, held}) {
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
    const taken = new Set();
    const marks = [];
    for (const u of units) {
        if (taken.has(u.id)) continue;
        taken.add(u.id);
        const members = [u];
        if (zoom < GROUP_ZOOM && u.id !== held)
            for (const o of units) {
                if (taken.has(o.id) || o.slot !== u.slot || o.id === held || Math.abs(o.lat - u.lat) > 20) continue;
                const [x, y] = offset(u, o);
                if (Math.hypot(x, y) >= size * GROUP_AT) continue;
                taken.add(o.id);
                members.push(o);
            }
        const lead = leaderOf(members);
        let x = 0;
        let y = 0;
        if (members.length > 1) {
            groups.set(lead.id, members);
            for (const m of members) {
                if (m !== lead) hidden.add(m.id);
                const d = offset(lead, m);
                x += d[0] / members.length;
                y += d[1] / members.length;
            }
        }
        marks.push({u: lead, x, y, fromX: x, fromY: y});
    }

    const near = [];
    for (let i = 0; i < marks.length; i++)
        for (let j = i + 1; j < marks.length; j++) {
            if (Math.abs(marks[i].u.lat - marks[j].u.lat) > 20) continue;
            const [x, y] = offset(marks[i].u, marks[j].u);
            if (Math.hypot(x, y) < size * 4) near.push([marks[i], marks[j], x, y]);
        }
    const most = size * (zoom < GROUP_ZOOM ? 0.55 : 1.6);
    for (let pass = 0; pass < PASSES; pass++)
        for (const [a, b, x, y] of near) {
            let dx = x + b.x - a.x;
            let dy = y + b.y - a.y;
            let d = Math.hypot(dx, dy);
            if (d >= size * CLEAR) continue;
            if (d < 0.5) {
                const turn = marks.indexOf(b) * 2.4;
                [dx, dy, d] = [Math.cos(turn), Math.sin(turn), 1];
            }
            const push = (size * CLEAR - d) / d / (a.u.id === held || b.u.id === held ? 1 : 2);
            for (const [m, sign] of [
                [a, -1],
                [b, 1],
            ]) {
                if (m.u.id === held) continue;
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
