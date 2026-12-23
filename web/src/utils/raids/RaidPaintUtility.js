// Draws everything in a raid that moves: domes, batteries, missiles, interceptors, bursts.
import {geoDest, interpGC} from "@game/utils/geo/GeodesicUtility.js";
import {GLOBE_COLORS as C} from "../../constants/globe/GlobeColorConstants.js";
import {domeShape, groundRing} from "../globe/GlobePaintUtility.js";
import {RAID} from "../../constants/raids/RaidConstants.js";

// How high a missile is drawn at the top of its flight. Only the drawing uses it.
const PEAK_KM = 420;
const TRAIL = 0.2;

export const EFFECT_SECONDS = {stop: 0.85, miss: 0.5, hit: 1.4, trail: 0.45};

const easeOut = (t) => 1 - (1 - t) ** 3;

// A tapered stripe through points, thin at the tail and full width at the head.
function ribbon(ctx, points, width, tailColor, headColor) {
    if (points.length < 2) return;
    const left = [];
    const right = [];
    points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(points.length - 1, i + 1)];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const n = Math.hypot(dx, dy) || 1;
        const w = (width / 2) * (i / (points.length - 1)) ** 0.8;
        left.push([p[0] - (dy / n) * w, p[1] + (dx / n) * w]);
        right.push([p[0] + (dy / n) * w, p[1] - (dx / n) * w]);
    });
    const tail = points[0];
    const head = points[points.length - 1];
    const paint = ctx.createLinearGradient(tail[0], tail[1], head[0], head[1]);
    paint.addColorStop(0, tailColor);
    paint.addColorStop(1, headColor);
    ctx.fillStyle = paint;
    ctx.beginPath();
    [...left, ...right.reverse()].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
}

function missilePoint(camera, m, progress) {
    const [lng, lat] = interpGC(m.fromLng, m.fromLat, m.toLng, m.toLat, progress);
    return camera.project(lng, lat, Math.sin(progress * Math.PI) * PEAK_KM);
}

// The line each missile will follow over the ground, shown while the visitor is choosing.
export function drawApproaches(ctx, camera, raid, k) {
    ctx.save();
    ctx.setLineDash([2 * k, 7 * k]);
    ctx.lineCap = "round";
    ctx.lineWidth = 2 * k;
    ctx.strokeStyle = C.hostile;
    ctx.globalAlpha = 0.75;
    for (const m of raid.missiles) {
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
            const [lng, lat] = interpGC(m.fromLng, m.fromLat, m.toLng, m.toLat, 1 - (i / 12) * 0.5);
            const [x, y] = camera.project(lng, lat);
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
        }
        ctx.stroke();
    }
    ctx.restore();
}

export function buildDome(camera, battery, rise = 1) {
    return {
        ...domeShape(camera, battery.lng, battery.lat, battery.range, rise, geoDest),
        hole: battery.minRange ? groundRing(camera, battery.lng, battery.lat, battery.minRange, geoDest) : null,
    };
}

export function drawDome(ctx, dome, k, {ghost = false, hot = 0} = {}) {
    ctx.save();
    ctx.fillStyle = C.friendly;
    ctx.globalAlpha = ghost ? 0.07 : 0.09;
    ctx.fill(dome.base);
    const shade = ctx.createLinearGradient(0, dome.top, 0, dome.bottom);
    shade.addColorStop(0, "rgba(158, 203, 255, 0.34)");
    shade.addColorStop(0.5, "rgba(95, 168, 255, 0.12)");
    shade.addColorStop(1, "rgba(61, 118, 255, 0.05)");
    ctx.globalAlpha = (ghost ? 0.55 : 0.85) + hot * 0.15;
    ctx.fillStyle = shade;
    ctx.fill(dome.shell);
    ctx.strokeStyle = C.friendly;
    ctx.lineWidth = 0.8 * k;
    ctx.globalAlpha = 0.16 + hot * 0.3;
    ctx.stroke(dome.ribs);
    ctx.globalAlpha = ghost ? 0.7 : 0.95;
    ctx.lineWidth = (ghost ? 1.2 : 1.8) * k;
    if (ghost) ctx.setLineDash([6 * k, 5 * k]);
    ctx.stroke(dome.shell);
    if (dome.hole) {
        ctx.setLineDash([3 * k, 4 * k]);
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 1.2 * k;
        ctx.stroke(dome.hole);
    }
    ctx.restore();
}

// The space a token and a city's mark take up, in px at a scale of 1.
export const TOKEN_RADIUS = 19;
export const CITY_RADIUS = 11;

// A counter with a thick blue base, the unit's icon and an arc that refills as it reloads.
export function drawToken(ctx, x, y, icon, k, {ghost = false, ready = 1, drop = 0} = {}) {
    const r = 15 * k;
    ctx.save();
    ctx.translate(x, y - drop);
    ctx.globalAlpha = ghost ? 0.8 : 1;
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.75 + drop, r * 1.15, r * 0.55, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = C.tokenSide;
    ctx.beginPath();
    ctx.arc(0, 4 * k, r, 0, 7);
    ctx.fill();
    ctx.fillStyle = C.token;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 2.4 * k;
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + ready * 2 * Math.PI);
    ctx.stroke();
    if (icon) ctx.drawImage(icon, -10 * k, -10 * k, 20 * k, 20 * k);
    ctx.restore();
}

// Ties a token to the spot its battery stands on, when the two are drawn apart.
export function drawLeader(ctx, site, token, k) {
    if (Math.hypot(site[0] - token[0], site[1] - token[1]) < 1) return;
    ctx.save();
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = C.ink;
    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.moveTo(...site);
    ctx.lineTo(...token);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(site[0], site[1], 2.6 * k, 0, 7);
    ctx.fill();
    ctx.restore();
}

export function drawCity(ctx, x, y, share, k) {
    ctx.save();
    ctx.translate(x, y);
    const r = 6.5 * k;
    ctx.fillStyle = "#000000";
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3 * k, 0, 7);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (share <= 0) {
        ctx.strokeStyle = C.hostile;
        ctx.lineWidth = 3 * k;
        ctx.lineCap = "butt";
        ctx.beginPath();
        ctx.moveTo(-r * 0.8, -r * 0.8);
        ctx.lineTo(r * 0.8, r * 0.8);
        ctx.moveTo(r * 0.8, -r * 0.8);
        ctx.lineTo(-r * 0.8, r * 0.8);
        ctx.stroke();
    } else {
        ctx.fillStyle = C.ink;
        ctx.beginPath();
        ctx.arc(0, 0, 3.4 * k, 0, 7);
        ctx.fill();
        ctx.lineWidth = 2.2 * k;
        ctx.strokeStyle = C.hostile;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 7);
        ctx.stroke();
        ctx.strokeStyle = share === 1 ? C.ink : C.good;
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + share * 2 * Math.PI);
        ctx.stroke();
    }
    ctx.restore();
}

export function drawMissile(ctx, camera, m, k) {
    const from = Math.max(RAID.enterAt - 0.1, m.progress - TRAIL);
    const points = Array.from({length: 14}, (_, i) => missilePoint(camera, m, from + ((m.progress - from) * i) / 13));
    ribbon(ctx, points, 15 * k, "rgba(224, 87, 79, 0)", "rgba(224, 87, 79, 0.3)");
    ribbon(ctx, points, 7 * k, "rgba(224, 87, 79, 0.05)", C.hostile);
    ribbon(ctx, points.slice(7), 3 * k, "rgba(255, 217, 214, 0)", C.hostileCore);
    const [x, y] = points[13];
    const [px, py] = points[12];
    drawDart(ctx, x, y, Math.atan2(y - py, x - px), 9 * k, "#ffffff");
}

function drawDart(ctx, x, y, angle, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.7, size * 0.55);
    ctx.lineTo(-size * 0.35, 0);
    ctx.lineTo(-size * 0.7, -size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

const flightPoints = (camera, trail) => trail.map(([lng, lat, alt]) => camera.project(lng, lat, alt * PEAK_KM));

export function drawInterceptor(ctx, camera, it, k) {
    const points = flightPoints(camera, [...it.trail, [it.lng, it.lat, it.alt]]);
    if (points.length < 2) return;
    ribbon(ctx, points, 11 * k, "rgba(158, 203, 255, 0.08)", "rgba(158, 203, 255, 0.4)");
    ribbon(ctx, points, 4 * k, "rgba(158, 203, 255, 0.35)", C.friendlyCore);
    const [a, b] = points.slice(-2);
    drawDart(ctx, b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 7 * k, "#ffffff");
}

function polygon(ctx, sides, radius, turn, inner = 1) {
    ctx.beginPath();
    const n = inner === 1 ? sides : sides * 2;
    for (let i = 0; i < n; i++) {
        const r = i % 2 && inner !== 1 ? radius * inner : radius;
        const a = turn + (i / n) * 2 * Math.PI;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
}

function sparks(ctx, count, from, to, turn, width) {
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
        const a = turn + (i / count) * 2 * Math.PI;
        const reach = i % 3 === 0 ? 1 : 0.72;
        ctx.moveTo(Math.cos(a) * from * reach, Math.sin(a) * from * reach);
        ctx.lineTo(Math.cos(a) * to * reach, Math.sin(a) * to * reach);
    }
    ctx.stroke();
}

export function drawEffect(ctx, camera, fx, age, k) {
    const t = age / EFFECT_SECONDS[fx.type];
    if (t >= 1) return;
    if (fx.type === "trail") {
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ribbon(ctx, flightPoints(camera, fx.trail), 4 * k, "rgba(158, 203, 255, 0)", C.friendly);
        ctx.restore();
        return;
    }
    const [x, y] = camera.project(fx.lng, fx.lat, fx.alt * PEAK_KM);
    const grow = easeOut(t);
    ctx.save();
    ctx.lineJoin = "miter";
    if (fx.type === "hit") {
        // The wave runs along the ground, so it is drawn on the ground.
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = C.hostile;
        ctx.lineWidth = Math.max(0.5, 7 * k * (1 - t));
        ctx.stroke(groundRing(camera, fx.lng, fx.lat, 20 + 170 * grow, geoDest));
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(0.5, 3 * k * (1 - t));
        ctx.stroke(groundRing(camera, fx.lng, fx.lat, 10 + 110 * grow, geoDest));
        ctx.restore();
    }
    ctx.translate(x, y);
    if (fx.type === "miss") {
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = "#8a93a3";
        ctx.lineWidth = 2 * k;
        polygon(ctx, 8, (5 + 9 * grow) * k, fx.turn);
        ctx.stroke();
    } else {
        const size = (fx.type === "hit" ? 40 : 34) * k;
        const wave = fx.type === "hit" ? C.hostile : C.friendly;
        ctx.globalAlpha = 1 - t * t;
        ctx.strokeStyle = wave;
        ctx.lineWidth = Math.max(0.5, 6 * k * (1 - t));
        polygon(ctx, 12, size * (0.25 + grow), fx.turn);
        ctx.stroke();
        sparks(ctx, 12, size * 1.35 * grow * 0.7, size * 1.5 * grow, fx.turn, 2.2 * k * (1 - t) + 0.4);
        if (t < 0.45) {
            ctx.globalAlpha = 1 - t / 0.45;
            ctx.fillStyle = wave;
            polygon(ctx, 8, size * (0.95 - t), fx.turn, 0.45);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            polygon(ctx, 8, size * (0.66 - t), fx.turn, 0.5);
            ctx.fill();
        }
    }
    ctx.restore();
}
