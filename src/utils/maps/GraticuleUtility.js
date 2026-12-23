// Lines of latitude and longitude as GeoJSON: every 15 degrees, and every 5 marked `fine` for close in.
const STEP = 5;
const MAJOR = 15;
const MAX_LAT = 85;

function line(coordinates, degrees) {
    return {
        type: "Feature",
        properties: {fine: degrees % MAJOR === 0 ? 0 : 1, zero: degrees === 0 ? 1 : 0},
        geometry: {type: "LineString", coordinates},
    };
}

export function graticule() {
    const features = [];
    for (let lng = -180; lng < 180; lng += STEP) {
        // The fine meridians stop short of the poles, where they would crowd into a blot.
        const reach = lng % MAJOR === 0 ? MAX_LAT : 70;
        const points = [];
        for (let lat = -reach; lat <= reach; lat += 5) points.push([lng, lat]);
        features.push(line(points, lng));
    }
    for (let lat = -80; lat <= 80; lat += STEP) {
        const points = [];
        for (let lng = -180; lng <= 180; lng += 5) points.push([lng, lat]);
        features.push(line(points, lat));
    }
    return {type: "FeatureCollection", features};
}
