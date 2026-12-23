// How big unit badges and bursts are drawn at each zoom, as [zoom, badge, burst]. They shrink with the planet
// so a pulled back view stays readable.
const ZOOM_SCALE = [
    [1.5, 0.36, 0.3],
    [2.6, 0.52, 0.5],
    [3.6, 0.78, 0.78],
    [5, 1, 1.05],
    [7, 1.35, 1.7],
];

export function markScaleAt(zoom) {
    const z = Math.min(Math.max(zoom, ZOOM_SCALE[0][0]), ZOOM_SCALE.at(-1)[0]);
    const i = Math.max(
        1,
        ZOOM_SCALE.findIndex((s) => z <= s[0]),
    );
    const [z0, unit0, burst0] = ZOOM_SCALE[i - 1],
        [z1, unit1, burst1] = ZOOM_SCALE[i];
    const t = (z - z0) / (z1 - z0);
    return {unit: unit0 + (unit1 - unit0) * t, burst: burst0 + (burst1 - burst0) * t};
}
