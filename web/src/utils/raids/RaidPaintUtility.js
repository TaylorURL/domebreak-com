// Draws everything in a raid that moves: domes, batteries, missiles, interceptors, bursts. Sizes, colors and
// shapes follow the game's own map, and the bursts are the game's.
import {VIT_GREEN, VIT_RED, VIT_WHITE} from "@game/utils/vitality/VitalityUtility.js";
import {geoDest, interpGC} from "@game/utils/geo/GeodesicUtility.js";
import {BURSTS, paintBurst} from "@game/utils/effects/BurstPaintUtility.js";
import {GLOBE_COLORS as C} from "../../constants/globe/GlobeColorConstants.js";
import {domeShape, groundRing} from "../globe/GlobePaintUtility.js";
import {RAID} from "../../constants/raids/RaidConstants.js";

// How high a missile is drawn at the top of its flight. Only the drawing uses it.
const PEAK_KM = 420;
const TRAIL = 0.3;

const HOSTILE = {core: C.hostile, hot: C.hostileHot};
const SHIELD = {core: C.friendly, hot: "#ffffff"};
// Length and half-width in px of the missile drawn at the nose of a ribbon.
const MISSILE_SIZE = [22, 5.2];
const INTERCEPTOR_SIZE = [17, 4];
// How far the token's arc sweeps when full, with the gap at the bottom.
const ARC = (280 / 180) * Math.PI;
const ARC_FROM = Math.PI / 2 + (2 * Math.PI - ARC) / 2;

const TRAIL_SECONDS = 0.45;

function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function mix(from, to, t) {
    const at = (hex, shift) => (parseInt(hex.slice(1), 16) >> shift) & 255;
    return `rgb(${[16, 8, 0].map((s) => Math.round(at(from, s) + (at(to, s) - at(from, s)) * t)).join(", ")})`;
}

// One tapered layer of a ribbon: a point at the tail, `half` px either side at the nose. `from` skips the
// part of the tail before that fraction.
function ribbonLayer(ctx, points, half, color, tailAlpha, noseAlpha, from = 0) {
    const last = points.length - 1;
    const start = Math.floor(last * from);
    if (last - start < 1) return;
    const left = [];
    const right = [];
    for (let i = start; i <= last; i++) {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(last, i + 1)];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const n = Math.hypot(dx, dy) || 1;
        const w = half * (0.08 + 0.92 * Math.max(0, (i / last - from) / (1 - from)) ** 1.4);
        left.push([points[i][0] - (dy / n) * w, points[i][1] + (dx / n) * w]);
        right.push([points[i][0] + (dy / n) * w, points[i][1] - (dx / n) * w]);
    }
    const paint = ctx.createLinearGradient(...points[0], ...points[last]);
    paint.addColorStop(from, rgba(color, tailAlpha));
    paint.addColorStop(1, rgba(color, noseAlpha));
    ctx.fillStyle = paint;
    ctx.beginPath();
    [...left, ...right.reverse()].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
}

// A wide glow, the owner's color, then a white-hot center near the nose.
function drawRibbon(ctx, points, ink, width) {
    if (points.length < 2) return;
    ribbonLayer(ctx, points, width * 4.2, ink.core, 0, 0.34);
    ribbonLayer(ctx, points, width * 2, ink.core, 0.12, 1);
    ribbonLayer(ctx, points, width * 0.85, ink.hot, 0, 1, 0.42);
}

// The missile at the front of a ribbon: a finned dart in white over a dark keyline.
function drawHead(ctx, points, [length, half], ink, k) {
    const [x, y] = points[points.length - 1];
    const [px, py] = points[points.length - 2];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, length * 1.25);
    glow.addColorStop(0, rgba(ink.core, 0.95));
    glow.addColorStop(0.28, rgba(ink.core, 0.42));
    glow.addColorStop(1, rgba(ink.core, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-length * 1.25, -length * 1.25, length * 2.5, length * 2.5);
    ctx.rotate(Math.atan2(y - py, x - px) + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -length * 0.6);
    for (const [a, b] of [
        [0.62, -0.18],
        [0.62, 0.2],
        [1.35, 0.46],
        [0, 0.3],
        [-1.35, 0.46],
        [-0.62, 0.2],
        [-0.62, -0.18],
    ]) {
        ctx.lineTo(half * a, length * b);
    }
    ctx.closePath();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = C.border;
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.fill();
    ctx.restore();
}

function missilePoint(camera, m, progress) {
    const [lng, lat] = interpGC(m.fromLng, m.fromLat, m.toLng, m.toLat, progress);
    return camera.project(lng, lat, Math.sin(progress * Math.PI) * PEAK_KM);
}

// Where each missile is going: a dashed line down to its target and a ring on what it will hit. The lines
// break around `names`, the boxes the city names stand in.
export function drawApproaches(ctx, camera, raid, k, flying, names) {
    ctx.save();
    ctx.save();
    const open = new Path2D();
    open.rect(-1e4, -1e4, 2e4, 2e4);
    for (const b of names) open.rect(b.left - 2, b.top, b.right - b.left + 4, b.bottom - b.top);
    ctx.clip(open, "evenodd");
    ctx.strokeStyle = C.hostile;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2 * k;
    ctx.setLineDash([4 * k, 4 * k]);
    const targets = new Map();
    for (const m of raid.missiles) {
        if (flying && m.state !== "flying") continue;
        targets.set(`${m.toLng},${m.toLat}`, [m.toLng, m.toLat]);
        const from = flying ? m.progress : 0.5;
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
            const [x, y] = missilePoint(camera, m, from + ((1 - from) * i) / 12);
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
        }
        ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = C.hostile;
    ctx.lineWidth = 2.5 * k;
    ctx.fillStyle = C.hostile;
    for (const at of targets.values()) {
        const [x, y] = camera.project(...at);
        ctx.beginPath();
        ctx.arc(x, y, 13 * k, 0, 7);
        ctx.globalAlpha = 0.22;
        ctx.fill();
        ctx.globalAlpha = 1;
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

// A see-through blue shell that brightens toward its outline, with thin ribs and a solid line at its foot.
export function drawDome(ctx, dome, k, {ghost = false, hot = 0} = {}) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.globalAlpha = ghost ? 0.6 : 1;
    ctx.fillStyle = rgba(C.mine, 0.14 + hot * 0.12);
    ctx.fill(dome.shell);
    ctx.save();
    ctx.clip(dome.shell);
    for (const [w, a] of [
        [34, 0.07],
        [18, 0.1],
        [7, 0.18],
    ]) {
        ctx.lineWidth = w * k;
        ctx.strokeStyle = rgba("#6e98ff", a);
        ctx.stroke(dome.shell);
    }
    ctx.restore();
    ctx.lineWidth = 0.9 * k;
    ctx.strokeStyle = rgba("#6188ff", 0.24 + hot * 0.3);
    ctx.stroke(dome.ribs);
    ctx.lineWidth = 1.1 * k;
    ctx.strokeStyle = rgba("#8fb0ff", 0.75);
    ctx.stroke(dome.shell);
    if (ghost) ctx.setLineDash([6 * k, 5 * k]);
    ctx.lineWidth = 1.8 * k;
    ctx.strokeStyle = rgba(C.mine, 0.86);
    ctx.stroke(dome.base);
    if (dome.hole) {
        ctx.setLineDash([]);
        ctx.lineWidth = 1.4 * k;
        ctx.strokeStyle = rgba(C.mine, 0.8);
        ctx.stroke(dome.hole);
    }
    ctx.restore();
}

// The space a token and a city's mark take up, in px at a scale of 1.
export const TOKEN_RADIUS = 19;
export const CITY_RADIUS = 11;

// A thick plate in the player's blue with the unit's mark on it, inside an arc that refills as it reloads.
export function drawToken(ctx, x, y, icon, k, {ghost = false, ready = 1, drop = 0} = {}) {
    ctx.save();
    ctx.translate(x, y - drop);
    ctx.scale(k, k);
    ctx.globalAlpha = ghost ? 0.8 : 1;
    ctx.fillStyle = rgba(C.border, 0.7);
    ctx.beginPath();
    ctx.arc(0, 3, 17, 0, 7);
    ctx.fill();
    ctx.lineWidth = 3;
    for (const [color, share] of [
        [C.plate, 1],
        [C.mine, ready],
    ]) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, 15.5, ARC_FROM, ARC_FROM + ARC * share);
        ctx.stroke();
    }
    ctx.fillStyle = C.plate;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, 7);
    ctx.clip();
    ctx.fillStyle = mix("#ffffff", C.mine, 0.82);
    ctx.fillRect(-12, -12, 24, 24);
    ctx.fillStyle = C.mine;
    ctx.fillRect(-12, -1, 24, 13);
    ctx.fillStyle = mix("#000000", C.mine, 0.62);
    ctx.fillRect(-12, 6.7, 24, 6);
    if (icon) ctx.drawImage(icon, -9.5, -9.5, 19, 19);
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

// A white dot ringed in its owner's color. Damage adds a ring that thickens and reddens; a city that has
// fallen is a dark hole ringed in red.
export function drawCity(ctx, x, y, share, k) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    const circle = (r) => {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 7);
    };
    if (share <= 0) {
        circle(9);
        ctx.fillStyle = C.border;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = C.hostile;
        ctx.stroke();
    } else {
        circle(4.6);
        ctx.fillStyle = C.ink;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = C.mine;
        ctx.stroke();
        if (share < 1) {
            circle(8.5);
            ctx.lineWidth = 4 - 2.6 * share;
            ctx.strokeStyle =
                share < 0.5 ? mix(VIT_RED, VIT_WHITE, share * 2) : mix(VIT_WHITE, VIT_GREEN, share * 2 - 1);
            ctx.stroke();
        }
    }
    ctx.restore();
}

export function drawMissile(ctx, camera, m, k) {
    const from = Math.max(RAID.enterAt - 0.1, m.progress - TRAIL);
    const points = Array.from({length: 20}, (_, i) => missilePoint(camera, m, from + ((m.progress - from) * i) / 19));
    drawRibbon(ctx, points, HOSTILE, 2.4 * k);
    drawHead(ctx, points, MISSILE_SIZE, HOSTILE, k);
}

const flightPoints = (camera, trail) => trail.map(([lng, lat, alt]) => camera.project(lng, lat, alt * PEAK_KM));

export function drawInterceptor(ctx, camera, it, k) {
    const points = flightPoints(camera, [...it.trail, [it.lng, it.lat, it.alt]]);
    if (points.length < 2) return;
    drawRibbon(ctx, points, SHIELD, 1.5 * k);
    drawHead(ctx, points, INTERCEPTOR_SIZE, SHIELD, k);
}

// The raid's cities stand closer together than the game's, so its bursts are drawn smaller.
const BURST_SCALE = 0.72;
const BURST_KIND = {stop: "intercept", miss: "miss", hit: "hit"};
const burstKind = (fx) => (fx.fell ? "destroy" : BURST_KIND[fx.type]);

export const effectSeconds = (fx) => (fx.type === "trail" ? TRAIL_SECONDS : BURSTS[burstKind(fx)].life / 1000);

export function drawEffect(ctx, camera, fx, age, k) {
    const t = age / effectSeconds(fx);
    if (t >= 1) return;
    ctx.save();
    if (fx.type === "trail") {
        const points = flightPoints(camera, fx.trail);
        ctx.globalAlpha = 1 - t;
        if (points.length > 1) ribbonLayer(ctx, points, 3 * k, C.friendly, 0, 1);
    } else {
        ctx.translate(...camera.project(fx.lng, fx.lat, fx.alt * PEAK_KM));
        ctx.scale(k * BURST_SCALE, k * BURST_SCALE);
        paintBurst(ctx, burstKind(fx), t, fx.seed);
    }
    ctx.restore();
}
