// The map's own fill patterns: a diagonal hatch for allied land and a stipple for fallout. Drawn here
// instead of loaded, so they need no request and match the display's pixel density.
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

export const HATCH_PATTERN = "db-hatch";
export const STIPPLE_PATTERN = "db-stipple";
const RATIO = 2;

function tile(size, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size * RATIO;
    const ctx = canvas.getContext("2d");
    ctx.scale(RATIO, RATIO);
    draw(ctx, size);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// The line repeats past each corner, so neighbouring tiles join without a break.
const hatch = () =>
    tile(8, (ctx, s) => {
        ctx.strokeStyle = "#5fa8ff";
        ctx.lineWidth = 1.5;
        for (const shift of [-s, 0, s]) {
            ctx.beginPath();
            ctx.moveTo(shift - 1, s + 1);
            ctx.lineTo(shift + s + 1, -1);
            ctx.stroke();
        }
    });

const stipple = () =>
    tile(8, (ctx, s) => {
        ctx.fillStyle = "#dce6f1";
        for (const [x, y] of [
            [s * 0.25, s * 0.25],
            [s * 0.75, s * 0.75],
        ]) {
            ctx.beginPath();
            ctx.arc(x, y, 0.95, 0, Math.PI * 2);
            ctx.fill();
        }
    });

export function addMapPatterns(map) {
    safeMap(map, (m) => {
        if (!m.hasImage(HATCH_PATTERN)) m.addImage(HATCH_PATTERN, hatch(), {pixelRatio: RATIO});
        if (!m.hasImage(STIPPLE_PATTERN)) m.addImage(STIPPLE_PATTERN, stipple(), {pixelRatio: RATIO});
    });
}
