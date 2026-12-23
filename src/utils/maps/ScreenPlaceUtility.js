// Where a point falls on screen, in pixels from the map's center, worked out without asking the map. Close enough
// to tell which marks would touch; the map's own project() is what places them.
const RAD = Math.PI / 180;
const WORLD_PX = 512; // the world's width at zoom 0

export function screenPlacer({zoom, lat, lng, globe}) {
    const radius = (WORLD_PX * 2 ** zoom) / (2 * Math.PI);
    const turn = (to) => (to - lng - Math.round((to - lng) / 360) * 360) * RAD;
    if (!globe) return (p) => [turn(p.lng) * radius, -Math.log(Math.tan(Math.PI / 4 + (p.lat * RAD) / 2)) * radius];
    const sin0 = Math.sin(lat * RAD),
        cos0 = Math.cos(lat * RAD);
    // The globe is drawn at the size the flat map has at the center's latitude.
    const r = radius / Math.max(0.2, cos0);
    return (p) => {
        const sin = Math.sin(p.lat * RAD),
            cos = Math.cos(p.lat * RAD),
            t = turn(p.lng);
        if (sin0 * sin + cos0 * cos * Math.cos(t) < 0) return null; // on the far side
        return [r * cos * Math.sin(t), -r * (cos0 * sin - sin0 * cos * Math.cos(t))];
    };
}
