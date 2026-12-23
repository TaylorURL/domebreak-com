// Where each strike's tag sits on the timeline. Tags hold their moment while there is room; when several land
// together they spread sideways, still in order, so as many as fit keep their names.
import {timelinePosition} from "./StrikeUtility.js";

export const TIMELINE_ROWS = 2;
const GAP_PX = 6;

// Returns the seated groups as {g, at, x, w, row}, where `at` is the true moment and `x` the tag, and the `rest`
// that found no room. `widthOf` gives a group's tag width. `rowOf` remembers each group's row, so a tag doesn't hop
// between them.
export function seatStrikes(groups, {span, width, widthOf, morePx, rowOf}) {
    const whole = seat(groups, Array(TIMELINE_ROWS).fill(width), {span, widthOf, rowOf});
    // A crowded lane gives up the end of its last row to the button that opens the rest.
    const {seated, rest} = whole.rest.length
        ? seat(groups, [...Array(TIMELINE_ROWS - 1).fill(width), width - morePx], {span, widthOf, rowOf})
        : whole;
    for (const g of rest) rowOf.delete(g.key);
    for (const s of seated) rowOf.set(s.g.key, s.row);
    return {seated, rest};
}

function seat(groups, limits, {span, widthOf, rowOf}) {
    const rows = limits.map(() => []);
    const used = limits.map(() => 0);
    const seated = [];
    const rest = [];
    for (const g of groups) {
        const at = timelinePosition(g.eta) * span;
        const w = widthOf(g);
        let row = -1;
        let x = Infinity;
        const was = rowOf.get(g.key);
        for (let r = 0; r < limits.length; r++) {
            if (rows[r].length && used[r] + w > limits[r]) continue;
            const last = rows[r][rows[r].length - 1];
            const free = Math.max(at, last ? last.x + last.w + GAP_PX : 0);
            // A tag leaves the row it had only when the other is clearly closer to its moment.
            if (free < x - (r === was ? -(w + GAP_PX) / 2 : 1)) {
                x = free;
                row = r;
            }
        }
        if (row < 0) {
            rest.push(g);
            continue;
        }
        const tag = {g, at, x, w, row};
        rows[row].push(tag);
        used[row] += w + GAP_PX;
        seated.push(tag);
    }
    // Tags pushed past the end are drawn back in, each making room for the next.
    rows.forEach((row, r) => {
        let limit = limits[r];
        for (let i = row.length - 1; i >= 0; i--) {
            row[i].x = Math.min(row[i].x, limit - row[i].w);
            limit = row[i].x - GAP_PX;
        }
    });
    return {seated, rest};
}
