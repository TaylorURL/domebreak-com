import {CHART, CHART_FONT, CHART_LABEL_FONT, TRACK, TRACK_BANDS} from "../../constants/charts/ChartStyleConstants.js";
import {STEP_RINGS} from "../../constants/strikes/StrikeStepConstants.js";
import {TARGET} from "../../constants/strikes/StrikeSiteConstants.js";
import {UNITS} from "@game/constants/units/UnitConstants.js";
import {WARHEADS} from "@game/constants/warheads/WarheadConstants.js";
import {missileSprite} from "@game/services/maps/MissileSpriteService.js";
import {geoDest} from "@game/utils/geo/GeodesicUtility.js";
import {azimuthal} from "../charts/AzimuthalUtility.js";
import {STRIKE, countdownText} from "./StrikeTimelineUtility.js";

const project = azimuthal(...TARGET.at);
const TAU = Math.PI * 2;
// Below this many pixels per kilometer the batteries would sit on top of each other, so they are drawn as points.
const DETAIL_SCALE = 0.1;
const RING_SECONDS = [10, 20, 30, 40, 50, 60, 70];
// The bearing the ring labels sit on, in radians from north, clear of every track.
const RING_LABEL_AT = 0.98;
// Every circle around the target is this many kilometers per second of ballistic flight apart.
const BALLISTIC_KPS = UNITS.silo.speed;

const NAME_FONT = `600 13px ${CHART_LABEL_FONT}`;
// Pixels kept between the clock and the path of a missile under it: its glow, and enough that it is never half in at the edge.
const CROSSING_ROOM = 32;
// How wide a unit mark is drawn, its outline included.
const MARK_SIZE = 34;
// How plainly a reach must show before the points are named, from 0 to 1.
const NAMED_REACH = 0.35;

const NAMES = {
    aegis: "Aegis",
    thaad: "THAAD",
    patriot: "Patriot",
    battery: "SAM",
    radar: "Radar",
    reconsat: "Recon Satellite",
    silo: "Silo",
    hypersonicbty: "Hypersonic Battery",
};
const LABEL_SIDE = {"ICBM 1": -1, "ICBM 2": 1, "HYP 3": -1};

/** Turns the chart file into paths a canvas can draw at any zoom, with the unit marks to stamp on them. */
export function compileChart(data, marks) {
    const path = (d) => new Path2D(d);
    return {
        home: path(data.fills.home),
        ally: path(data.fills.ally),
        rival: path(data.fills.rival),
        neutral: path(data.fills.neutral),
        seam: path(data.seam),
        borders: path(data.borders),
        states: path(data.states),
        contours: data.contours.map(path),
        dots: data.dots,
        marks,
        graticule: graticule(),
    };
}

function graticule() {
    const lines = [];
    for (let lat = 10; lat <= 80; lat += 10) {
        const points = [];
        for (let lng = -180; lng <= 180; lng += 3) points.push(project(lng, lat));
        lines.push({label: `${lat}\u00b0N`, points});
    }
    for (let lng = -180; lng < 180; lng += 15) {
        const points = [];
        for (let lat = 0; lat <= 80; lat += 4) points.push(project(lng, lat));
        const east = ((lng + 540) % 360) - 180;
        lines.push({
            label: east === -180 ? "180\u00b0" : `${Math.abs(east)}\u00b0${east < 0 ? "W" : east ? "E" : ""}`,
            points,
        });
    }
    for (const line of lines) {
        line.path = new Path2D();
        line.points.forEach(([x, y], i) => line.path[i ? "lineTo" : "moveTo"](x, y));
    }
    return lines;
}

/** The camera that fits `view` into the part of the canvas the readouts leave clear. */
export function fitCamera([left, top, right, bottom], {width, height, inset}) {
    const clearWidth = width - inset.left - inset.right;
    const clearHeight = height - inset.top - inset.bottom;
    const scale = Math.min(clearWidth / (right - left), clearHeight / (bottom - top));
    return {x: (left + right) / 2, y: (top + bottom) / 2, scale};
}

const originOf = (camera, {width, height, inset}) => [
    inset.left + (width - inset.left - inset.right) / 2 - camera.x * camera.scale,
    inset.top + (height - inset.top - inset.bottom) / 2 - camera.y * camera.scale,
];

/** Moves the view over until the hypersonic missile's path runs below the clock, all the way in from the chart's edge. */
export function clearCrossing(camera, frame) {
    const [fromX, fromY] = SITES.rounds.find(({unit}) => unit === "hypersonicbty").km;
    const slope = fromY / fromX;
    const [x, y] = originOf(camera, frame);
    const clocks = frame.blocks.filter(([left, , wide]) => left + wide < frame.width / 2);
    const lowest = Math.max(0, ...clocks.map(([, top, , high]) => top + high)) + CROSSING_ROOM;
    const short = lowest - (y - slope * x);
    return short > 0 ? {...camera, x: camera.x + short / slope / camera.scale} : camera;
}

/** Sea, land, borders, graticule and cities: everything that only changes with the camera. */
export function paintGround(ctx, chart, camera, frame) {
    const {width, height, ratio} = frame;
    const {scale} = camera;
    const [ox, oy] = originOf(camera, frame);
    const toScreen = () => ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const toGround = () => ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * ox, ratio * oy);

    toScreen();
    ctx.fillStyle = CHART.sea;
    ctx.fillRect(0, 0, width, height);
    toGround();
    ctx.lineJoin = "round";
    const line = (path, color, px) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = px / scale;
        ctx.stroke(path);
    };
    const fill = (path, color) => {
        ctx.fillStyle = color;
        ctx.fill(path, "evenodd");
    };
    for (const path of chart.contours) line(path, CHART.contour, 1);
    fill(chart.neutral, CHART.land);
    line(chart.borders, CHART.border, 1);
    line(chart.neutral, CHART.coast, 0.75);

    fill(chart.ally, CHART.ally);
    ctx.save();
    ctx.clip(chart.ally, "evenodd");
    toScreen();
    ctx.strokeStyle = CHART.allyHatch;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // Anchored to the ground, so the hatch travels with the land instead of sliding under it.
    const shift = (((ox + oy) % 7) + 7) % 7;
    for (let x = shift - 7; x < width + height; x += 7) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x - height, height);
    }
    ctx.stroke();
    ctx.restore();
    toGround();
    line(chart.ally, CHART.allyLine, 0.75);

    fill(chart.rival, CHART.rival);
    line(chart.rival, CHART.rivalLine, 1);
    fill(chart.seam, CHART.rival);
    fill(chart.home, CHART.home);
    if (scale > 0.09) line(chart.states, CHART.state, 1);
    line(chart.home, CHART.homeLine, 1);
    for (const {path} of chart.graticule) line(path, CHART.grid, 1);

    toScreen();
    const size = scale > DETAIL_SCALE ? 2.5 : 1.5;
    for (const [group, color] of [
        ["ally", CHART.cityAlly],
        ["rival", CHART.cityRival],
        ["home", CHART.cityHome],
    ]) {
        ctx.fillStyle = color;
        for (const [x, y] of chart.dots[group])
            ctx.fillRect(ox + x * scale - size / 2, oy + y * scale - size / 2, size, size);
    }
}

/** Degree ticks where the graticule meets the chart's edge, labeled along the top. */
export function paintFrame(ctx, chart, camera, frame) {
    const {width, height, ratio} = frame;
    const [ox, oy] = originOf(camera, frame);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.strokeStyle = "rgba(168, 177, 189, 0.7)";
    ctx.fillStyle = CHART.gridText;
    ctx.font = `10px ${CHART_FONT}`;
    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    ctx.lineWidth = 1;
    ctx.beginPath();
    let last = -Infinity;
    const top = [];
    for (const {points, label} of chart.graticule) {
        for (let i = 1; i < points.length; i += 1) {
            const ax = ox + points[i - 1][0] * camera.scale;
            const ay = oy + points[i - 1][1] * camera.scale;
            const bx = ox + points[i][0] * camera.scale;
            const by = oy + points[i][1] * camera.scale;
            if (ay > 0 !== by > 0) {
                const x = ax + ((0 - ay) / (by - ay)) * (bx - ax);
                if (x > 0 && x < width) top.push([x, label]);
            }
            if (ay > height !== by > height) {
                const x = ax + ((height - ay) / (by - ay)) * (bx - ax);
                ctx.moveTo(x, height);
                ctx.lineTo(x, height - 5);
            }
            if (ax > width !== bx > width) {
                const y = ay + ((width - ax) / (bx - ax)) * (by - ay);
                ctx.moveTo(width, y);
                ctx.lineTo(width - 5, y);
            }
            if (ax > 0 !== bx > 0) {
                const y = ay + ((0 - ax) / (bx - ax)) * (by - ay);
                ctx.moveTo(0, y);
                ctx.lineTo(5, y);
            }
        }
    }
    for (const [x, label] of top.sort((a, b) => a[0] - b[0])) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 5);
        if (x - last > 46 && x > 24 && x < width - 24 && frame.edgeLabels) {
            ctx.fillText(label, x, 8);
            last = x;
        }
    }
    ctx.stroke();
}

// Places that never move, projected once.
const SITES = {
    rounds: STRIKE.rounds.map((round) => ({...round, km: project(...round.at)})),
    batteries: STRIKE.batteries.map((battery) => ({
        ...battery,
        km: project(...battery.at),
        ownRing: ringAround(battery.at, UNITS[battery.unit].range),
        linkedRing: ringAround(battery.at, battery.reach),
        nearRing: battery.near ? ringAround(battery.at, battery.near) : null,
    })),
    shots: STRIKE.shots.map((shot) => ({
        ...shot,
        km: shot.track.map((at) => project(...at)),
        atKm: shot.at ? project(...shot.at) : null,
    })),
    radar: {...STRIKE.radar, at: project(...STRIKE.radar.at), ring: ringAround(STRIKE.radar.at, STRIKE.radar.km)},
    reply: {...STRIKE.reply, points: replyTrack()},
};

function ringAround(at, km) {
    const points = [];
    for (let i = 0; i <= 72; i += 1) points.push(project(...geoDest(...at, km, (i / 72) * 360)));
    return points;
}

function replyTrack() {
    const points = [];
    for (let i = 0; i <= 80; i += 1) {
        const [lng, lat] = STRIKE.pathPoint(STRIKE.reply, i / 80);
        points.push(project(lng, lat));
    }
    return points;
}

const mix = (a, b, f) => a + (b - a) * f;
const clamp01 = (n) => Math.min(1, Math.max(0, n));

/** The eased state the painter keeps between frames: how visible each ring is and how far the radar link has spread. */
export function ringTargets(step, progress, still) {
    return {...STEP_RINGS[step], link: step === "track" && !still ? clamp01((progress - 0.25) / 0.45) : 1};
}

/** Everything that moves: sensors, batteries, rounds, interceptors and what they leave behind. */
export function paintStrike(ctx, chart, camera, frame, time, rings) {
    const {width, height, ratio} = frame;
    const {scale} = camera;
    const [ox, oy] = originOf(camera, frame);
    const at = ([x, y]) => [ox + x * scale, oy + y * scale];
    const detail = scale > DETAIL_SCALE;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";

    const trace = (points, count = points.length) => {
        ctx.beginPath();
        for (let i = 0; i < count; i += 1) {
            const [x, y] = at(points[i]);
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
        }
    };
    // Names wait until everything else is drawn, then take the first of their places that is free. The most important
    // choose first, and one with no free place is left out.
    const names = [];
    const taken = frame.blocks.map(([x, y, w, h]) => [x - 4, y - 4, x + w + 4, y + h + 4]);
    const name = (words, places, {color = CHART.text, font = NAME_FONT, plate = true, edge, rank = 1, onPlace} = {}) =>
        names.push({words, places, color, font, plate, edge, rank, onPlace});
    const beside = (x, y, side, gap) => [
        [x + side * gap, y, side],
        [x - side * gap, y, -side],
    ];
    // A moving round's clock may also sit a line lower or higher, clear of whatever is beside the round.
    const trailing = (x, y, side) =>
        [side, -side].flatMap((to) =>
            [0, 24, -24, -30, 36, -36, -48, 48, 60].map((drop) => [x + to * 14, y + drop, to]),
        );
    const placeNames = () => {
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const top = frame.edgeLabels ? 22 : 2;
        for (const {words, places, color, font, plate, edge, onPlace} of names.sort((a, b) => b.rank - a.rank)) {
            ctx.font = font;
            const wide = ctx.measureText(words).width;
            for (const [x, y, side] of places) {
                if (x < 0 || x > width) continue;
                const left = side > 0 ? x : side < 0 ? x - wide : x - wide / 2;
                const box = [left - 5, y - 9, left + wide + 5, y + 9];
                if (box[0] < 4 || box[2] > width - 4 || box[1] < top || box[3] > height) continue;
                if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
                taken.push(box);
                onPlace?.(left - 5, y);
                if (plate) {
                    ctx.fillStyle = CHART.plate;
                    ctx.fillRect(box[0], box[1], wide + 10, 18);
                } else {
                    ctx.strokeStyle = CHART.sea;
                    ctx.lineWidth = 4;
                    ctx.lineJoin = "round";
                    ctx.strokeText(words, left, y + 0.5);
                }
                if (edge) {
                    ctx.fillStyle = edge;
                    ctx.fillRect(box[0], box[1], 2, 18);
                }
                ctx.fillStyle = color;
                ctx.fillText(words, left, y + 0.5);
                break;
            }
        }
    };

    // Seconds to impact at ballistic speed, as rings around the target.
    const [tx, ty] = at([0, 0]);
    ctx.strokeStyle = CHART.ring;
    ctx.lineWidth = 1;
    ctx.setLineDash([1, 5]);
    for (const seconds of RING_SECONDS) {
        ctx.beginPath();
        ctx.arc(tx, ty, seconds * BALLISTIC_KPS * scale, 0, TAU);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const seconds of RING_SECONDS) {
        const r = seconds * BALLISTIC_KPS * scale;
        // Too close to the target, the number would sit under the names there.
        if (r < 90 || (!detail && seconds < 20)) continue;
        const x = tx + r * Math.sin(RING_LABEL_AT);
        const y = ty - r * Math.cos(RING_LABEL_AT);
        name(`${seconds} s`, [[x, y, 0]], {color: CHART.gridText, font: `11px ${CHART_FONT}`, plate: false, rank: 0});
    }

    // The satellite and what it can see.
    const lng = STRIKE.satellite.at[0] + (time - STRIKE.start) * STRIKE.satellite.drift;
    const satellite = [lng, STRIKE.satellite.at[1]];
    if (rings.reconsat > 0.02) {
        trace(ringAround(satellite, STRIKE.satellite.km));
        ctx.globalAlpha = rings.reconsat;
        ctx.fillStyle = "rgba(158, 203, 255, 0.07)";
        ctx.fill();
        ctx.strokeStyle = CHART.cyan;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // Reach: the battery's own, then what a radar link stretches it to.
    if (rings.radar > 0.02) {
        trace(SITES.radar.ring);
        ctx.globalAlpha = rings.radar;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = CHART.cyan;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
    }
    for (const battery of SITES.batteries) {
        const alpha = rings[battery.unit];
        if (alpha < 0.02) continue;
        const reach = battery.ownRing.map((point, i) => [
            mix(point[0], battery.linkedRing[i][0], rings.link),
            mix(point[1], battery.linkedRing[i][1], rings.link),
        ]);
        ctx.globalAlpha = alpha;
        trace(reach);
        if (alpha > 0.8) {
            ctx.fillStyle = "rgba(158, 203, 255, 0.06)";
            ctx.fill();
        }
        ctx.strokeStyle = CHART.cyan;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        if (battery.nearRing && alpha > 0.8) {
            trace(battery.nearRing);
            ctx.setLineDash([3, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
    }

    const marker = (type, side, [x, y], label, facing = 1) => {
        const reach = type === "reconsat" ? 16 : 14;
        // It fades out before the edge of the chart, or anything lying over the chart, can cut it in half.
        const clear = Math.min(
            x - reach,
            width - x - reach,
            y - reach,
            height - y - reach,
            ...frame.blocks.map(([bx, by, w, h]) => Math.max(bx - x, x - bx - w, by - y, y - by - h) - reach),
        );
        if (clear <= 0) return;
        ctx.globalAlpha = Math.min(1, clear / 6);
        ctx.drawImage(chart.marks[`${type}|${side}`], x - MARK_SIZE / 2, y - MARK_SIZE / 2, MARK_SIZE, MARK_SIZE);
        ctx.globalAlpha = 1;
        taken.push([x - reach, y - reach, x + reach, y + reach]);
        if (label) name(label, beside(x, y, facing, reach + 9));
    };
    // From afar the batteries are only points, so their names stand in a list beside the circles, each on a line to its
    // own point.
    const namePoints = () => {
        const showing = SITES.batteries.filter(({unit}) => rings[unit] > NAMED_REACH);
        if (!showing.length) return;
        const points = SITES.batteries.map(({unit, km}) => [unit, at(km)]);
        if (rings.radar > NAMED_REACH) points.push(["radar", at(SITES.radar.at)]);
        points.sort((a, b) => a[1][1] - b[1][1]);
        const start = Math.max(...showing.map(({km, reach}) => at(km)[0] + reach * scale)) + 16;
        points.forEach(([unit, [x, y]], i) => {
            const row = ty + 10 - (points.length - 1 - i) * 19;
            const places = [
                [start, row, 1],
                [width - 10, row, -1],
            ];
            const onPlace = (left) => {
                ctx.strokeStyle = CHART.cyan;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x + 3, y);
                ctx.lineTo(left, row);
                ctx.stroke();
            };
            name(NAMES[unit], places, {color: CHART.cyan, rank: 4, onPlace});
        });
    };
    const mark = (x, y, color, size = 4.5) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(x - size, y - size);
        ctx.lineTo(x + size, y + size);
        ctx.moveTo(x + size, y - size);
        ctx.lineTo(x - size, y + size);
        ctx.stroke();
    };
    const burst = (x, y, age, color, reach) => {
        if (age < 0) return;
        const grow = 1 - Math.exp(-age * 2.4);
        ctx.strokeStyle = color;
        for (const [share, base] of [
            [1, 0.9],
            [0.55, 0.6],
        ]) {
            ctx.globalAlpha = base * Math.max(0.25, Math.exp(-age / 3));
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, reach * share * grow, 0, TAU);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    };
    const missile = (kind, side, x, y, angle) => {
        taken.push([x - 7, y - 7, x + 7, y + 7]);
        const sprite = missileSprite(kind, side, TRACK[side].mark);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle + Math.PI / 2);
        ctx.drawImage(sprite.image, -sprite.width / 2, -sprite.height / 2, sprite.width, sprite.height);
        ctx.restore();
    };
    // A flown path, `points` from launch to nose: the smoke widens toward the tail while the bright core thins.
    const trail = (points, side, wide, bands, alpha = 1) => {
        const {core, smoke} = TRACK[side];
        const last = points.length - 1;
        ctx.lineCap = "round";
        for (let band = 2; band >= 0; band -= 1) {
            const start = Math.floor((last * (2 - band)) / 3);
            const end = Math.ceil((last * (3 - band)) / 3);
            ctx.beginPath();
            for (let i = start; i <= end; i += 1) ctx[i === start ? "moveTo" : "lineTo"](...points[i]);
            if (bands.smoke) {
                ctx.globalAlpha = bands.smoke[band] * alpha;
                ctx.strokeStyle = smoke;
                ctx.lineWidth = wide * TRACK_BANDS.smokeWidth[band];
                ctx.stroke();
            }
            ctx.globalAlpha = bands.core[band] * alpha;
            ctx.strokeStyle = core;
            ctx.lineWidth = Math.max(0.5, wide * TRACK_BANDS.coreWidth[band]);
            ctx.stroke();
        }
        ctx.lineCap = "butt";
        ctx.globalAlpha = 1;
    };
    const ahead = (points, side) => {
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = TRACK[side].mark;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        points.forEach((point, i) => ctx[i ? "lineTo" : "moveTo"](...point));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
    };
    // Where a missile will land: a ring with four ticks.
    const aim = (x, y, side) => {
        ctx.strokeStyle = TRACK[side].mark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, TAU);
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            ctx.moveTo(x + dx * 6, y + dy * 6);
            ctx.lineTo(x + dx * 13, y + dy * 13);
        }
        ctx.stroke();
    };

    // Rounds. The chart is centered on the target, so every inbound track is a straight line to the middle.
    const inbound = [];
    for (const round of SITES.rounds) {
        if (time < round.launched) continue;
        const f = clamp01((Math.min(time, round.ended) - round.launched) / round.flight);
        const from = at(round.km);
        const now = at([round.km[0] * (1 - f), round.km[1] * (1 - f)]);
        const over = time >= round.ended;
        const flown = [0, 1, 2, 3].map((i) => [0, 1].map((axis) => mix(from[axis], now[axis], i / 3)));
        const left = over ? Math.max(0.22, 1 - (time - round.ended) / 6) : 1;
        if (!over) ahead([now, [tx, ty]], "hostile");
        trail(flown, "hostile", WARHEADS[round.warhead].trailW, TRACK_BANDS.missile, left);
        if (!over) inbound.push({round, now, angle: Math.atan2(ty - now[1], tx - now[0])});
    }

    // Interceptors.
    for (const shot of SITES.shots) {
        if (time < shot.fired) continue;
        const age = time - shot.ended;
        if (age > 9) continue;
        const count = Math.min(shot.km.length, Math.max(2, Math.round((time - shot.fired) * 30)));
        const flown = shot.km.slice(0, count).map(at);
        trail(flown, "int", 1.8, TRACK_BANDS.interceptor, age > 0 ? Math.max(0, 1 - age / 9) * 0.8 : 1);
        if (age < 0) {
            const [x, y] = flown.at(-1);
            const [bx, by] = flown.at(-2);
            missile(shot.unit === "thaad" ? "heavydart" : "dart", "int", x, y, Math.atan2(y - by, x - bx));
        }
    }
    for (const shot of SITES.shots) {
        const age = time - shot.ended;
        if (!shot.atKm || age < 0 || (!shot.hit && age > 5)) continue;
        const [x, y] = at(shot.atKm);
        if (shot.hit) {
            burst(x, y, age, CHART.cyan, 20);
            mark(x, y, CHART.cyan);
            if (age < 14)
                name(`${shot.round} stopped`, beside(x, y, LABEL_SIDE[shot.round], 14), {color: CHART.cyan, rank: 3});
        } else if (age < 3) {
            ctx.globalAlpha = 1 - age / 3;
            ctx.strokeStyle = CHART.cyan;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, TAU);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }

    // The answer, from launch to the silo that fired first.
    const {reply} = SITES;
    if (time > reply.launched) {
        const f = clamp01((time - reply.launched) / reply.flight);
        const spot = f * (reply.points.length - 1);
        const whole = Math.min(reply.points.length - 2, Math.floor(spot));
        const now = [0, 1].map((axis) => mix(reply.points[whole][axis], reply.points[whole + 1][axis], spot - whole));
        const done = [...reply.points.slice(0, whole + 1), now];
        const rest = [now, ...reply.points.slice(whole + 1)];
        if (f < 1) {
            ahead(rest.map(at), "own");
            aim(...at(reply.points.at(-1)), "own");
        }
        trail(done.map(at), "own", WARHEADS[reply.warhead].trailW, TRACK_BANDS.missile);
        if (f >= 1) burst(...at(reply.points.at(-1)), time - reply.lands, TRACK.own.mark, 26);
    }

    // The satellite, under the launch sites it passes over.
    if (rings.reconsat > 0.1)
        marker("reconsat", "own", at(project(...satellite)), frame.siteLabels ? NAMES.reconsat : null);

    // Launch sites.
    for (const round of SITES.rounds)
        marker(
            round.unit,
            "hostile",
            at(round.km),
            frame.siteLabels && (time < round.launched + 12 || detail) ? NAMES[round.unit] : null,
            LABEL_SIDE[round.id],
        );

    // Radar and batteries, as markers up close and points from afar.
    const active = (unit) =>
        STRIKE.shots.some((shot) => shot.unit === unit && time >= shot.fired && time < shot.ended + 1.5);
    if (detail) {
        marker("radar", "own", at(SITES.radar.at), NAMES.radar);
        for (const battery of SITES.batteries)
            marker(battery.unit, "own", at(battery.km), NAMES[battery.unit], battery.km[0] < 0 ? -1 : 1);
    } else {
        const points = SITES.batteries.map(({unit, km}) => [unit, km]);
        if (rings.radar > NAMED_REACH) points.push(["radar", SITES.radar.at]);
        for (const [unit, km] of points) {
            const [x, y] = at(km);
            ctx.fillStyle = active(unit) ? CHART.text : CHART.cyan;
            ctx.fillRect(x - 3, y - 3, 6, 6);
        }
        namePoints();
    }
    // Up close it would sit on top of the radar.
    if (time > reply.launched - 3 && !detail) marker("silo", "own", at(reply.points[0]), "Your Silo", 1);

    // The target.
    const hit = time >= 0;
    if (hit) {
        burst(tx, ty, time, CHART.red, Math.max(34, 90 * scale * 1.6));
        ctx.strokeStyle = CHART.red;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, Math.max(8, 90 * scale), 0, TAU);
        ctx.stroke();
    }
    ctx.fillStyle = hit ? CHART.red : CHART.text;
    ctx.fillRect(tx - 3.5, ty - 3.5, 7, 7);
    if (inbound.length) aim(tx, ty, "hostile");
    name(
        hit ? `${TARGET.name} ${STRIKE.cityLeft}/${STRIKE.cityHp}` : TARGET.name,
        [
            [tx, ty + 27, 0],
            [tx - 18, ty + 14, -1],
        ],
        {color: hit ? CHART.redText : CHART.text, font: `600 14px ${CHART_LABEL_FONT}`, rank: 6},
    );

    // Heads and their clocks last, over everything.
    const covered = ([x, y]) =>
        x < 0 || y < 0 || frame.blocks.some(([bx, by, w, h]) => x > bx && x < bx + w && y > by && y < by + h);
    for (const {round, now, angle} of inbound) {
        missile(round.warhead, "hostile", ...now, angle);
        if (covered(now)) continue;
        name(`${round.id}  ${countdownText(round.lands - time)}`, trailing(...now, LABEL_SIDE[round.id]), {
            edge: TRACK.hostile.mark,
            font: `12px ${CHART_FONT}`,
            rank: 5,
        });
    }
    if (time > reply.launched && time < reply.lands) {
        const f = (time - reply.launched) / reply.flight;
        const i = Math.min(reply.points.length - 2, Math.floor(f * (reply.points.length - 1)));
        const [ax, ay] = at(reply.points[i]);
        const [bx, by] = at(reply.points[i + 1]);
        const g = f * (reply.points.length - 1) - i;
        const x = mix(ax, bx, g);
        const y = mix(ay, by, g);
        missile(reply.warhead, "own", x, y, Math.atan2(by - ay, bx - ax));
        name(`REPLY  ${countdownText(reply.lands - time)}`, trailing(x, y, 1), {
            edge: TRACK.own.mark,
            font: `12px ${CHART_FONT}`,
            rank: 5,
        });
    }
    placeNames();
}
