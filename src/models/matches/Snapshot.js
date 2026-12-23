// Shrinks world snapshots to fit a home upload. Cities and neutral nations are most of the world and only their
// slow totals drift, so a snapshot carries the rows that really changed plus a rotating slice of the rest. The
// slice also repairs a player who missed a snapshot, within REFRESH_SNAPSHOTS.
const REFRESH_SNAPSHOTS = 25;

// What must differ before a row is sent early. Population, small repairs and neutral points wait for the slice.
const SIGNATURES = {
    cities: (c) => JSON.stringify({...c, pop: 0, hp: Math.ceil(c.hp)}),
    nations: (n) => JSON.stringify(n.active === false ? {...n, points: 0} : n),
};

export function createPacker() {
    const seen = Object.fromEntries(Object.keys(SIGNATURES).map((k) => [k, []]));
    let turn = 0;
    // Splits `world` into the parts sent whole and, per packed list, its length and the [index, row] pairs due.
    return (world) => {
        const rest = {...world};
        const rows = {};
        for (const [key, sign] of Object.entries(SIGNATURES)) {
            const list = world[key];
            delete rest[key];
            const due = [];
            list.forEach((row, i) => {
                const sig = sign(row);
                if (sig === seen[key][i] && i % REFRESH_SNAPSHOTS !== turn) return;
                seen[key][i] = sig;
                due.push([i, row]);
            });
            rows[key] = {length: list.length, due};
        }
        turn = (turn + 1) % REFRESH_SNAPSHOTS;
        return {world: rest, rows};
    };
}

// Rebuilds the full world from a packed snapshot and the lists held so far. `held` is updated in place.
export function unpack({world, rows}, held) {
    for (const [key, {length, due}] of Object.entries(rows)) {
        const list = (held[key] || []).slice(0, length);
        for (const [i, row] of due) list[i] = row;
        held[key] = list;
    }
    return {...world, ...held};
}

// The lists a player starts from: those of the full world sent when they join.
export function heldRows(world) {
    return Object.fromEntries(Object.keys(SIGNATURES).map((k) => [k, world[k]]));
}
