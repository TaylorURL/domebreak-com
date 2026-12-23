// Azimuthal equidistant projection: from the centre, every distance and bearing is true, so a range ring is a
// circle and a missile bound for the centre flies a straight line.

const R_EARTH_KM = 6371;
const RAD = Math.PI / 180;

/**
 * @param {number} lng0 centre longitude
 * @param {number} lat0 centre latitude
 * @returns {(lng: number, lat: number) => [number, number]} kilometers right of and below the centre
 */
export function azimuthal(lng0, lat0) {
    const sin0 = Math.sin(lat0 * RAD);
    const cos0 = Math.cos(lat0 * RAD);
    return (lng, lat) => {
        const la = lat * RAD;
        const dl = (lng - lng0) * RAD;
        const sin = Math.sin(la);
        const cos = Math.cos(la);
        const cosC = Math.max(-1, Math.min(1, sin0 * sin + cos0 * cos * Math.cos(dl)));
        const c = Math.acos(cosC);
        const k = c < 1e-9 ? 1 : c / Math.sin(c);
        return [R_EARTH_KM * k * cos * Math.sin(dl), -R_EARTH_KM * k * (cos0 * sin - sin0 * cos * Math.cos(dl))];
    };
}
