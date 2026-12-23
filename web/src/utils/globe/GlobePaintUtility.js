// Draws the still part of the map: sea, land in flat tones, a bright line along each border.
import {GLOBE_COLORS as C} from "../../constants/globe/GlobeColorConstants.js";

function trace(path, points) {
    points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
}

// `cut` is the [west, south, east, north] box a map was trimmed to. Its straight sides are not
// borders, so they are filled but never drawn as lines.
function nationPaths(camera, rings, cut) {
    const fill = new Path2D();
    const line = new Path2D();
    const onCut = (p, q) => cut && [0, 2].some((i) => Math.abs(p[0] - cut[i]) < 0.05 && Math.abs(q[0] - cut[i]) < 0.05);
    for (const ring of rings) {
        const at = ring.map(([a, b]) => camera.projectGround(a, b));
        if (!at.some((p) => p[2])) continue;
        trace(fill, at);
        fill.closePath();
        let drawing = false;
        for (let i = 1; i < at.length; i++) {
            if (!at[i][2] || !at[i - 1][2] || onCut(ring[i], ring[i - 1])) {
                drawing = false;
                continue;
            }
            if (!drawing) line.moveTo(at[i - 1][0], at[i - 1][1]);
            line.lineTo(at[i][0], at[i][1]);
            drawing = true;
        }
    }
    return {fill, line};
}

function paintGraticule(ctx, camera, step) {
    ctx.strokeStyle = C.graticule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const run = (points) => {
        let drawing = false;
        for (const [a, b] of points) {
            const [x, y, seen] = camera.projectGround(a, b);
            if (seen && drawing) ctx.lineTo(x, y);
            else if (seen) ctx.moveTo(x, y);
            drawing = seen;
        }
    };
    for (let lng = -180; lng < 180; lng += step) {
        run(Array.from({length: 57}, (_, i) => [lng, -84 + i * 3]));
    }
    for (let lat = -80; lat <= 80; lat += step) {
        run(Array.from({length: 121}, (_, i) => [-180 + i * 3, lat]));
    }
    ctx.stroke();
}

// `nations` is a list of {iso, rings, cut?}; `ownIso` is the one painted as the player's.
// `weight` scales the border lines and `lift` is how far own land stands off the sea, in px.
export function paintGlobe(ctx, camera, {nations, ownIso, width, height, weight = 1, lift = 0, step = 10}) {
    ctx.fillStyle = C.space;
    ctx.fillRect(0, 0, width, height);

    const disc = new Path2D();
    const rim = camera.horizon();
    trace(disc, rim);
    disc.closePath();
    const top = Math.min(...rim.map((p) => p[1]));

    // Three hard steps of blue outside the edge of the globe.
    ctx.lineJoin = "round";
    [
        [26, 0.05],
        [13, 0.09],
        [5, 0.2],
    ].forEach(([w, alpha]) => {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = C.rim;
        ctx.lineWidth = w * 2;
        ctx.stroke(disc);
    });
    ctx.globalAlpha = 1;

    const sea = ctx.createLinearGradient(0, Math.max(0, top), 0, Math.max(0, top) + height * 0.7);
    sea.addColorStop(0, C.seaFar);
    sea.addColorStop(1, C.seaNear);
    ctx.fillStyle = sea;
    ctx.fill(disc);
    ctx.save();
    ctx.clip(disc);
    paintGraticule(ctx, camera, step);

    const ordered = [...nations].sort((a, b) => (a.iso === ownIso) - (b.iso === ownIso));
    for (const nation of ordered) {
        const own = nation.iso === ownIso;
        const tone = own ? C.own : C.other;
        const {fill, line} = nationPaths(camera, nation.rings, nation.cut);
        if (own && lift) {
            ctx.save();
            ctx.translate(0, lift);
            ctx.fillStyle = tone.side;
            ctx.fill(fill, "evenodd");
            ctx.restore();
        }
        ctx.fillStyle = tone.fill;
        ctx.fill(fill, "evenodd");
        ctx.save();
        ctx.clip(fill, "evenodd");
        ctx.strokeStyle = tone.band;
        for (const [w, alpha] of own
            ? [
                  [30, 0.35],
                  [14, 0.55],
              ]
            : [[12, 0.5]]) {
            ctx.globalAlpha = alpha;
            ctx.lineWidth = w * weight;
            ctx.stroke(line);
        }
        ctx.restore();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = tone.edge;
        ctx.lineWidth = (own ? 1.6 : 0.9) * weight;
        ctx.stroke(line);
    }
    ctx.restore();

    ctx.strokeStyle = C.friendly;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.2;
    ctx.stroke(disc);
    ctx.globalAlpha = 1;
}

// The dome over a battery: its footprint, rim and ribs, ready to draw. `reachKm` is the real
// radius on the ground; the height is a drawn one.
export function domeShape(camera, lng, lat, reachKm, rise, geoDest) {
    const height = reachKm * 0.42 * rise;
    const at = (azimuth, elevation) => {
        const [a, b] = geoDest(lng, lat, reachKm * Math.cos(elevation), azimuth);
        return camera.project(a, b, height * Math.sin(elevation));
    };
    const ring = (elevation, n = 48) => Array.from({length: n}, (_, i) => at((i / n) * 360, elevation));
    const base = ring(0, 72);
    const levels = [0.42, 0.84, 1.2].map((e) => ring(e));
    const cloud = [...base, ...levels.flat(), at(0, Math.PI / 2)];

    // Outline of everything above, walked around its outside.
    const sorted = cloud.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    const half = (list) => {
        const out = [];
        for (const p of list) {
            while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
            out.push(p);
        }
        out.pop();
        return out;
    };
    const hull = [...half(sorted), ...half(sorted.slice().reverse())];

    const toPath = (points, close = true) => {
        const path = new Path2D();
        trace(path, points);
        if (close) path.closePath();
        return path;
    };
    const ribs = new Path2D();
    for (let i = 0; i < 6; i++) {
        const arc = Array.from({length: 21}, (_, k) => {
            const e = (k / 20) * Math.PI;
            return e <= Math.PI / 2 ? at(i * 30, e) : at(i * 30 + 180, Math.PI - e);
        });
        trace(ribs, arc);
    }
    for (const level of levels.slice(0, 2)) {
        trace(ribs, level);
        ribs.closePath();
    }
    const ys = hull.map((p) => p[1]);
    return {
        base: toPath(base),
        shell: toPath(hull),
        ribs,
        top: Math.min(...ys),
        bottom: Math.max(...ys),
    };
}

// A footprint on the ground without the dome, for the zone a battery can't reach into.
export function groundRing(camera, lng, lat, km, geoDest) {
    const path = new Path2D();
    trace(
        path,
        Array.from({length: 60}, (_, i) => {
            const [a, b] = geoDest(lng, lat, km, i * 6);
            return camera.project(a, b);
        }),
    );
    path.closePath();
    return path;
}
