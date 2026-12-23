// Finds room for a country's name: off the unit badges around it, and never half under a HUD box.
import {markScaleAt} from "./MarkScaleUtility.js";

const BADGE_HALF = 15; // px at full size
// Places to try as [sideways in widths of the name, down in its heights], nearest first.
const SPOTS = [0, 0.25, -0.25, 0.5, -0.5]
    .flatMap((sx) => [0, 1, -1, 2, -2, 3, -3, 4, -4].map((sy) => [sx, sy]))
    .sort((a, b) => Math.hypot(a[0] * 6, a[1]) - Math.hypot(b[0] * 6, b[1]));

// `units` must be only those the player can see, or a name stepping aside would give a hidden one away.
// Returns place(x, y, w, h) for a name centered there: how far to move it as [right, down], or
// null when no spot is clear.
export function labelPlacer(map, units, boxes) {
    const half = BADGE_HALF * markScaleAt(map.getZoom()).unit;
    // Aircraft only pass by, and a name dodging them would never stand still.
    const marks = units.filter((u) => !u.phase).map((u) => map.project([u.lng, u.lat]));
    return (x, y, w, h) => {
        const spot = SPOTS.find(
            ([sx, sy]) =>
                !marks.some(
                    (m) => Math.abs(m.x - x - sx * w) < w / 2 + half && Math.abs(m.y - y - sy * h) < h / 2 + half,
                ),
        );
        if (!spot) return null;
        const dx = spot[0] * w,
            dy = spot[1] * h;
        const left = x + dx - w / 2,
            top = y + dy - h / 2;
        const covered = boxes.some(
            (b) => left < b.left + b.w && left + w > b.left && top < b.top + b.h && top + h > b.top,
        );
        return covered ? null : [dx, dy];
    };
}
