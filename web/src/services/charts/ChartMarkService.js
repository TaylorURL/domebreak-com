// Loads the game's own unit marks as pictures a canvas can stamp, so a silo on the chart is the silo on the game's map.
import {unitMark} from "@game/services/icons/UnitMarkService.js";

const MARKS = [
    ["silo", "hostile"],
    ["hypersonicbty", "hostile"],
    ["silo", "own"],
    ["reconsat", "own"],
    ["radar", "own"],
    ["aegis", "own"],
    ["thaad", "own"],
    ["patriot", "own"],
    ["battery", "own"],
];

const built = (type, side) =>
    new Promise((resolve) => {
        const done = unitMark(type, side, () => resolve(unitMark(type, side)));
        if (done) resolve(done);
    });

/** Every mark the chart needs, by `type|side`. */
export async function loadChartMarks() {
    const marks = await Promise.all(
        MARKS.map(async ([type, side]) => {
            const image = new Image();
            // The game hands the mark over as a stylesheet address: url("data:...").
            image.src = (await built(type, side)).slice(5, -2);
            await image.decode();
            return [`${type}|${side}`, image];
        }),
    );
    return Object.fromEntries(marks);
}
