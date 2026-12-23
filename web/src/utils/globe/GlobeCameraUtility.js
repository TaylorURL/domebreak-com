// A camera over the globe. It turns longitude, latitude and height into a place on the
// canvas and back again. Lengths are kilometers until the last step.
const EARTH_KM = 6371;
const RAD = Math.PI / 180;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function toSpace(lng, lat, km = 0) {
    const r = EARTH_KM + km;
    const c = Math.cos(lat * RAD);
    return [r * c * Math.cos(lng * RAD), r * c * Math.sin(lng * RAD), r * Math.sin(lat * RAD)];
}

// `pitch` is degrees away from straight down and `bearing` is the compass direction at the
// top of the picture. Call `frame` or `frameGlobe` before projecting.
export function createCamera({lng, lat, distanceKm, pitch = 0, bearing = 0}) {
    const target = toSpace(lng, lat);
    const up = target.map((v) => v / EARTH_KM);
    const east = [-Math.sin(lng * RAD), Math.cos(lng * RAD), 0];
    const north = [
        -Math.sin(lat * RAD) * Math.cos(lng * RAD),
        -Math.sin(lat * RAD) * Math.sin(lng * RAD),
        Math.cos(lat * RAD),
    ];
    const cb = Math.cos(bearing * RAD);
    const sb = Math.sin(bearing * RAD);
    const ahead = add(
        [0, 0, 0].map((_, i) => north[i] * cb),
        east,
        sb,
    );
    const right = add(
        [0, 0, 0].map((_, i) => east[i] * cb),
        north,
        -sb,
    );
    const cp = Math.cos(pitch * RAD);
    const sp = Math.sin(pitch * RAD);
    const eye = add(add(target, up, distanceKm * cp), ahead, -distanceKm * sp);
    const forward = add(
        [0, 0, 0].map((_, i) => ahead[i] * sp),
        up,
        -cp,
    );
    const top = add(
        [0, 0, 0].map((_, i) => ahead[i] * cp),
        up,
        sp,
    );
    const eyeKm = Math.hypot(...eye);
    const eyeDir = eye.map((v) => v / eyeKm);
    // Ground nearer to the eye's own axis than this is in sight; the rest is over the horizon.
    const limb = (EARTH_KM * EARTH_KM) / eyeKm;
    const limbRadius = Math.sqrt(EARTH_KM * EARTH_KM - limb * limb);

    const view = {scale: 1, x: 0, y: 0};

    const flat = (p) => {
        const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
        const depth = Math.max(1, dot(v, forward));
        return [dot(v, right) / depth, -dot(v, top) / depth];
    };
    const place = (p) => {
        const [x, y] = flat(p);
        return [view.x + x * view.scale, view.y + y * view.scale];
    };

    // Whether the globe itself stands between the eye and the point.
    const hidden = (p) => {
        if (dot(p, eyeDir) >= limb) return false;
        const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
        const t = -dot(eye, v) / dot(v, v);
        if (t <= 0 || t >= 1) return false;
        const near = add(eye, v, t);
        return dot(near, near) < EARTH_KM * EARTH_KM;
    };

    const horizon = () => {
        const seed = Math.abs(eyeDir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const k = dot(seed, eyeDir);
        const a0 = add(seed, eyeDir, -k);
        const n = Math.hypot(...a0);
        const a = a0.map((v) => v / n);
        const b = [
            eyeDir[1] * a[2] - eyeDir[2] * a[1],
            eyeDir[2] * a[0] - eyeDir[0] * a[2],
            eyeDir[0] * a[1] - eyeDir[1] * a[0],
        ];
        const out = [];
        for (let i = 0; i < 180; i++) {
            const t = (i / 180) * 2 * Math.PI;
            const p = add(
                add(
                    eyeDir.map((v) => v * limb),
                    a,
                    limbRadius * Math.cos(t),
                ),
                b,
                limbRadius * Math.sin(t),
            );
            out.push(place(p));
        }
        return out;
    };

    return {
        // Scales the picture so every [lng, lat, km] point sits inside the rectangle.
        frame(points, rect) {
            const at = points.map(([a, b, km]) => flat(toSpace(a, b, km)));
            const xs = at.map((p) => p[0]);
            const ys = at.map((p) => p[1]);
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            view.scale = Math.min(rect.width / (x1 - x0), rect.height / (y1 - y0));
            view.x = rect.x + rect.width / 2 - ((x0 + x1) / 2) * view.scale;
            view.y = rect.y + rect.height / 2 - ((y0 + y1) / 2) * view.scale;
        },
        // Fits the whole globe in a circle.
        frameGlobe(x, y, radius) {
            view.scale = radius / (limbRadius / (eyeKm - limb));
            view.x = x;
            view.y = y;
        },
        project(a, b, km = 0) {
            return place(toSpace(a, b, km));
        },
        isHidden(a, b, km = 0) {
            return hidden(toSpace(a, b, km));
        },
        // Ground points over the horizon are pulled onto it, so a filled shape keeps its edge.
        projectGround(a, b) {
            const p = toSpace(a, b);
            const k = dot(p, eyeDir);
            if (k >= limb) return [...place(p), true];
            const off = add(p, eyeDir, -k);
            const n = Math.hypot(...off) || 1;
            return [
                ...place(
                    add(
                        eyeDir.map((v) => v * limb),
                        off,
                        limbRadius / n,
                    ),
                ),
                false,
            ];
        },
        // The [lng, lat] under a canvas point, or null for a point off the globe.
        unproject(x, y) {
            const fx = (x - view.x) / view.scale;
            const fy = (y - view.y) / view.scale;
            const ray = add(add(forward, right, fx), top, -fy);
            const a = dot(ray, ray);
            const b = 2 * dot(eye, ray);
            const c = eyeKm * eyeKm - EARTH_KM * EARTH_KM;
            const q = b * b - 4 * a * c;
            if (q < 0) return null;
            const p = add(eye, ray, (-b - Math.sqrt(q)) / (2 * a));
            return [Math.atan2(p[1], p[0]) / RAD, Math.asin(p[2] / EARTH_KM) / RAD];
        },
        horizon,
    };
}
