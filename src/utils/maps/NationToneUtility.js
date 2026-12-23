// Gives every country one of a few land tones so that no two neighbors share one, the way a printed
// political map does. Relation colors go over the tones, so the steps show through those too.
import {countryNeighbors} from "../geo/CountryOwnerUtility.js";

let groups = null;

// Lists of GID_0, one list per tone. Countries with the most neighbors pick first; each takes the
// least used tone no neighbor has.
export function nationToneGroups(tones) {
    if (groups?.length === tones) return groups;
    const neighbors = countryNeighbors();
    const order = [...neighbors.keys()].sort(
        (a, b) => neighbors.get(b).size - neighbors.get(a).size || (a < b ? -1 : 1),
    );
    const toneOf = new Map();
    const used = new Array(tones).fill(0);
    for (const gid of order) {
        const taken = new Set([...neighbors.get(gid)].map((n) => toneOf.get(n)));
        let best = -1;
        for (let t = 0; t < tones; t++) if (!taken.has(t) && (best < 0 || used[t] < used[best])) best = t;
        if (best < 0) best = used.indexOf(Math.min(...used));
        toneOf.set(gid, best);
        used[best]++;
    }
    groups = Array.from({length: tones}, () => []);
    for (const [gid, tone] of toneOf) groups[tone].push(gid);
    return groups;
}

// A MapLibre color expression that paints each country its tone.
export function nationToneColor(colors) {
    const pairs = [];
    nationToneGroups(colors.length).forEach((gids, i) => {
        if (gids.length) pairs.push(gids, colors[i]);
    });
    return pairs.length ? ["match", ["get", "GID_0"], ...pairs, colors[0]] : colors[0];
}
