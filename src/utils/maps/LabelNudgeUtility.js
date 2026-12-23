// Finds a clear spot for a country name near its center, so unit marks don't cover its letters.
const MARK_R = 17; // px, half a unit mark
const STEPS_Y = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];
const STEPS_X = [0, -1, 1, -2, 2, -3, 3, -4, 4];

// `at` is the name's center and `marks` the unit marks, all in screen px. Returns the [dx, dy] to move the name by.
export function nudgeLabel(at, text, size, marks) {
    const halfW = text.length * size * 0.27 + MARK_R;
    const halfH = size * 0.42 + MARK_R;
    const near = marks.filter(
        (m) => Math.abs(m.x - at.x) < halfW + size * 6 && Math.abs(m.y - at.y) < halfH + size * 6,
    );
    let best = [0, 0];
    let least = Infinity;
    for (const sy of STEPS_Y)
        for (const sx of STEPS_X) {
            const dx = sx * size * 1.2;
            const dy = sy * size * 0.9;
            // A mark under the name costs more than any move, and a shorter move beats a longer one.
            let cost = (Math.abs(sx) + Math.abs(sy)) * 0.12;
            for (const m of near) if (Math.abs(m.x - at.x - dx) < halfW && Math.abs(m.y - at.y - dy) < halfH) cost += 1;
            if (cost < least) {
                least = cost;
                best = [dx, dy];
            }
        }
    return best;
}
