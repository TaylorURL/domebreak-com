// Where each strike's tag sits on the timeline. Tags hold their moment while there is room; when several land
// together they spread sideways, still in order, so as many as fit keep their names.
import {timelinePosition} from "./StrikeUtility.js";

export const TIMELINE_ROWS = 2;
const GAP_PX = 6;

// Returns the seated groups as {g, at, x, row}, where `at` is the true moment and `x` the tag, and the `rest`
// that found no room. `rowOf` remembers each group's row, so a tag doesn't hop between them.
export function seatStrikes(groups, {span, width, tagPx, morePx, rowOf}) {
    const step = tagPx + GAP_PX;
    const perRow = Math.max(1, Math.floor((width + GAP_PX) / step));
    const crowded = groups.length > perRow * TIMELINE_ROWS;
    // A crowded lane gives up the end of its last row to the button that opens the rest.
    const limits = Array.from({length: TIMELINE_ROWS}, (_, r) =>
        crowded && r === TIMELINE_ROWS - 1 ? width - morePx : width,
    );
    const room = limits.map((w) => Math.max(1, Math.floor((w + GAP_PX) / step)));
    const rows = limits.map(() => []);
    const seated = [];
    const rest = [];
    for (const g of groups) {
        const at = timelinePosition(g.eta) * span;
        let row = -1;
        let x = Infinity;
        const was = rowOf.get(g.key);
        for (let r = 0; r < TIMELINE_ROWS; r++) {
            if (rows[r].length >= room[r]) continue;
            const last = rows[r][rows[r].length - 1];
            const free = Math.max(at, last ? last.x + step : 0);
            // A tag leaves the row it had only when the other is clearly closer to its moment.
            if (free < x - (r === was ? -step / 2 : 1)) {
                x = free;
                row = r;
            }
        }
        if (row < 0) {
            rest.push(g);
            rowOf.delete(g.key);
            continue;
        }
        const seat = {g, at, x, row};
        rows[row].push(seat);
        seated.push(seat);
        rowOf.set(g.key, row);
    }
    // Tags pushed past the end are drawn back in, each making room for the next.
    rows.forEach((row, r) => {
        let limit = limits[r] - tagPx;
        for (let i = row.length - 1; i >= 0; i--) {
            row[i].x = Math.min(row[i].x, limit);
            limit = row[i].x - step;
        }
    });
    return {seated, rest};
}
