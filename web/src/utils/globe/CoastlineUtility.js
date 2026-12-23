// Map outlines are stored as whole numbers, each a step from the one before.
export function readOutlines(map) {
    return map.nations.map(([iso, rings]) => ({
        iso,
        rings: rings.map((ring) => {
            const out = [];
            let x = 0;
            let y = 0;
            for (let i = 0; i < ring.length; i += 2) {
                x += ring[i];
                y += ring[i + 1];
                out.push([x / map.scale, y / map.scale]);
            }
            return out;
        }),
    }));
}

export function isInside(rings, lng, lat) {
    let inside = false;
    for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [xi, yi] = ring[i];
            const [xj, yj] = ring[j];
            if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
        }
    }
    return inside;
}

// The outline point closest to a place and how far off it is, in kilometers. Flat math, which
// is close enough at the distances a tap can be off by.
export function nearestShore(rings, lng, lat) {
    const squeeze = Math.cos((lat * Math.PI) / 180);
    let best = null;
    let bestSq = Infinity;
    for (const ring of rings) {
        for (const p of ring) {
            const dx = (p[0] - lng) * squeeze;
            const dy = p[1] - lat;
            const sq = dx * dx + dy * dy;
            if (sq < bestSq) {
                bestSq = sq;
                best = p;
            }
        }
    }
    return {at: best, km: Math.sqrt(bestSq) * 111.2};
}
