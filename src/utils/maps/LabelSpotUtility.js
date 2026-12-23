// Finds room for a country's name: off the unit badges around it, and never half under a HUD box.
import {markScaleAt} from "./MarkScaleUtility.js";

const BADGE_HALF = 15; // px at full size
const STEPS = [0, 1, -1, 2, -2, 3, -3, 4, -4]; // in heights of the name, nearest first

// `units` must be only those the player can see, or a name stepping aside would give a hidden one away.
// Returns place(x, y, w, h) for a name centered there: how far to move it down, or null when it can't be read.
export function labelPlacer(map, units, boxes) {
    const half = BADGE_HALF * markScaleAt(map.getZoom()).unit;
    // Aircraft only pass by, and a name dodging them would never stand still.
    const marks = units.filter((u) => !u.phase).map((u) => map.project([u.lng, u.lat]));
    return (x, y, w, h) => {
        let best = 0,
            fewest = Infinity;
        for (const step of STEPS) {
            const at = y + step * h;
            let under = 0;
            for (const m of marks) if (Math.abs(m.x - x) < w / 2 + half && Math.abs(m.y - at) < h / 2 + half) under++;
            if (under < fewest) {
                fewest = under;
                best = step * h;
            }
            if (!under) break;
        }
        const top = y + best - h / 2;
        const covered = boxes.some(
            (b) => x - w / 2 < b.left + b.w && x + w / 2 > b.left && top < b.top + b.h && top + h > b.top,
        );
        return covered ? null : best;
    };
}
