// Paints one frame of a burst on a 2D canvas, with the point it struck at 0,0. Hard edges and flat tones, stacked so
// it reads as a solid thing: light on the land, the far half of the shock front, smoke, fire, then the near half.
// `t` runs 0 to 1 over the burst's life.
import {clamp01} from "../math/MathUtility.js";

const WHITE = "#ffffff";
const STRIKE = {glow: "255,170,158", pale: "#ffd9d5", main: "#e0574f", deep: "#8f2e29"};
const SHIELD = {glow: "158,203,255", pale: "#d8eaff", main: "#9ecbff", deep: "#3d76ff"};
const DUST = {glow: "200,212,230", pale: "#dfe6f0", main: "#8f9bb0", deep: "#4c5a70"};
const SMOKE = {shade: "#10151d", body: "#2b3443", lit: "#5a6678"};
const ASH = {shade: "#171c26", body: "#454f61", lit: "#8a94a6"};

// Every kind of burst: its size and its life in ms. `r` is the reach of the shock front in px, and `up` and `out` are
// how far above and to each side of 0,0 it paints.
export const BURSTS = {
    hit: {r: 58, up: 84, out: 84, life: 820},
    destroy: {r: 82, up: 122, out: 112, life: 820},
    cluster: {r: 66, up: 84, out: 92, life: 1150},
    hypersonic: {r: 76, up: 124, out: 128, life: 620},
    nuclear: {r: 150, up: 210, out: 172, life: 2800},
    intercept: {r: 52, up: 72, out: 72, life: 700},
    mirv: {r: 34, up: 46, out: 46, life: 600},
    miss: {r: 20, up: 28, out: 28, life: 500},
    kill: {r: 40, up: 56, out: 56, life: 820},
};

// The land lies back from the viewer, so whatever hugs it is drawn this much flatter than it is wide.
const TILT = 0.58;
const TAU = Math.PI * 2;

const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const span = (t, from, to) => clamp01((t - from) / (to - from));

// A repeatable 0..1 for piece `i`, so a burst keeps its shape from frame to frame.
const scatter = (seed, i) => {
    const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    return x - Math.floor(x);
};

function disc(ctx, x, y, r) {
    if (r <= 0) return;
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
}

function landLight(ctx, r, alpha, glow) {
    if (alpha <= 0 || r <= 0) return;
    ctx.save();
    ctx.scale(1, TILT);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${glow},${alpha})`);
    g.addColorStop(0.45, `rgba(${glow},${alpha * 0.42})`);
    g.addColorStop(1, `rgba(${glow},0)`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath();
    disc(ctx, 0, 0, r);
    ctx.fill();
    ctx.restore();
}

function scorch(ctx, r, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#05070b";
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * TILT, 0, 0, TAU);
    ctx.fill();
}

// One half of a front running out over the land: a hard bright lip with a fainter wall of dust behind it. The far
// half goes under the fire and the near half over it.
function front(ctx, near, k, reach, ink, weight = 1, tilt = TILT, y = 0) {
    if (k <= 0 || k >= 1) return;
    const r = reach * easeOut(k);
    const left = 1 - k;
    const from = near ? 0 : Math.PI;
    const wall = reach * 0.3 * left * weight;
    const lip = reach * 0.085 * Math.pow(left, 0.7) * weight;
    if (r <= wall) return;
    ctx.globalAlpha = 0.5 * left;
    ctx.fillStyle = ink.main;
    ctx.beginPath();
    ctx.ellipse(0, y, r, r * tilt, 0, from, from + Math.PI);
    ctx.ellipse(0, y, r - wall, (r - wall) * tilt, 0, from + Math.PI, from, true);
    ctx.fill();
    ctx.globalAlpha = Math.min(1, left * 2.2);
    ctx.fillStyle = k < 0.45 ? WHITE : ink.pale;
    // Even at the sides, where the halves meet, and heavier toward the viewer.
    const side = Math.min(lip * 0.4, r);
    const deep = Math.min(lip * (near ? 0.62 : 0.34), r * tilt);
    ctx.beginPath();
    ctx.ellipse(0, y, r + side, r * tilt + deep, 0, from, from + Math.PI);
    ctx.ellipse(0, y, r - side, r * tilt - deep, 0, from + Math.PI, from, true);
    ctx.fill();
}

// A lump of overlapping balls, `[x, y, r]`, in flat tones. Each tone is a smaller set of the same balls moved by
// `lean`, so the lumps shade each other like one solid body.
function body(ctx, balls, tones, lean) {
    tones.forEach(([color, size], i) => {
        if (size <= 0) return;
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const [x, y, r] of balls) disc(ctx, x + lean[0] * r * i, y + lean[1] * r * i, r * size);
        ctx.fill();
    });
}

// Lit from the upper left, the way the globe is.
const SKY = [-0.15, -0.17];

function smoke(ctx, balls, alpha, tone = SMOKE) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    body(
        ctx,
        balls,
        [
            [tone.shade, 1],
            [tone.body, 0.84],
            [tone.lit, 0.5],
        ],
        SKY,
    );
}

// `cool` runs 0 to 1 as the fire goes out from the inside: white first, then pale, then the main color. Each tone is
// the whole lump drawn smaller about its own middle, so it shrinks as one patch.
function fire(ctx, balls, cool, ink) {
    if (cool >= 1) return;
    const n = balls.length;
    const cx = balls.reduce((sum, b) => sum + b[0], 0) / n;
    const cy = balls.reduce((sum, b) => sum + b[1], 0) / n;
    ctx.globalAlpha = 1;
    for (const [color, size, until] of [
        [ink.deep, 1, 1],
        [ink.main, 0.86, 0.84],
        [ink.pale, 0.64, 0.62],
        [WHITE, 0.46, 0.42],
    ]) {
        const q = size * Math.sqrt(1 - span(cool, until * 0.45, until));
        if (q <= 0) continue;
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const [x, y, r] of balls) disc(ctx, cx + (x - cx) * q, cy + (y - cy) * q + r * (1 - q) * 0.25, r * q);
        ctx.fill();
    }
}

// `n` balls round a middle one, for a lump about `r` across, squashed by `flat`.
function lump(seed, n, r, x, y, flat = 0.8) {
    const balls = [[x, y, r * 0.62]];
    for (let i = 0; i < n; i++) {
        const a = ((i + 0.6 * scatter(seed, i)) / n) * TAU;
        const d = r * (0.46 + 0.16 * scatter(seed + 1, i));
        balls.push([x + Math.cos(a) * d, y + Math.sin(a) * d * flat, r * (0.34 + 0.2 * scatter(seed + 2, i))]);
    }
    return balls;
}

// Pieces thrown up and out that fall back to the land. `fan` is [direction, width] of the throw in radians.
function debris(ctx, t, n, reach, seed, ink, high = 0.7, fan = [0, TAU], heavy = 1) {
    for (let i = 0; i < n; i++) {
        const k = span(t, 0.02 + 0.05 * scatter(seed + 7, i), 0.55 + 0.4 * scatter(seed + 9, i));
        if (k <= 0 || k >= 1) continue;
        const a = fan[0] + ((i + 0.8 * scatter(seed + 5, i)) / n - 0.5) * fan[1];
        const far = reach * (0.55 + 0.6 * scatter(seed + 1, i));
        const top = reach * high * (0.5 + 0.7 * scatter(seed + 3, i));
        const at = (q) => {
            const e = 1 - Math.pow(1 - q, 1.8);
            return [Math.cos(a) * far * e, Math.sin(a) * far * e * TILT - top * 4 * q * (1 - q)];
        };
        const [x1, y1] = at(k);
        const [x0, y0] = at(Math.max(0, k - 0.13));
        const len = Math.hypot(x1 - x0, y1 - y0) || 1;
        const w = reach * 0.036 * heavy * (1 - k * 0.55);
        const nx = (-(y1 - y0) / len) * w;
        const ny = ((x1 - x0) / len) * w;
        ctx.globalAlpha = 1;
        ctx.fillStyle = k < 0.3 ? WHITE : i % 2 ? ink.main : ink.pale;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1 + nx, y1 + ny);
        ctx.lineTo(x1 - nx, y1 - ny);
        ctx.fill();
    }
}

// Conventional: one round blast, one front, and a short column of smoke that outlives it.
function blast(ctx, t, {r}, seed, big) {
    landLight(ctx, r * 1.4, 0.75 * (1 - span(t, 0.08, 0.55)), STRIKE.glow);
    scorch(ctx, r * 0.46 * easeOut(t / 0.2), 0.75 * (1 - span(t, 0.7, 1)));
    const k = span(t, 0, 0.6);
    const k2 = big ? span(t, 0.16, 0.8) : 0;
    front(ctx, false, k, r, STRIKE);
    if (big) front(ctx, false, k2, r * 0.8, STRIKE, 0.7);
    const rise = easeOut(span(t, 0.08, 1));
    const gone = span(t, 0.62, 1);
    const s = r * (0.3 + 0.24 * rise) * (1 - gone * 0.45);
    if (t > 0.08) {
        smoke(ctx, lump(seed + 20, 5, s, 0, -r * 0.16 - r * 0.3 * rise), 1 - gone);
        smoke(ctx, lump(seed + 30, 6, s * 1.18, r * 0.05, -r * 0.3 - r * 0.62 * rise), 1 - gone);
    }
    const grow = easeOut(t / 0.16);
    const cool = span(t, 0.1, 0.62);
    if (big) {
        const late = span(t, 0.1, 0.72);
        for (const side of [-1, 1])
            if (late > 0)
                fire(
                    ctx,
                    lump(seed + 5 + side, 5, r * 0.3 * easeOut(late * 5), side * r * 0.42, r * 0.06 * side - r * 0.08),
                    late,
                    STRIKE,
                );
    }
    fire(ctx, lump(seed, big ? 8 : 7, r * 0.52 * grow, 0, -r * 0.16 - r * 0.22 * rise), cool, STRIKE);
    front(ctx, true, k, r, STRIKE);
    if (big) front(ctx, true, k2, r * 0.8, STRIKE, 0.7);
    debris(ctx, t, big ? 18 : 11, r * 1.05, seed, STRIKE);
}

// Cluster: a string of small pops scattered over the target, each with its own front and puff.
const POPS = 12;

function cluster(ctx, t, {r}, seed) {
    landLight(ctx, r * 1.15, 0.45 * (1 - span(t, 0.45, 0.8)), STRIKE.glow);
    const pops = Array.from({length: POPS}, (_, i) => {
        const a = i * 2.4 + scatter(seed, 0) * TAU;
        const d = r * Math.sqrt((i + 0.35) / POPS) * 0.94;
        const start = 0.46 * (i / POPS) + 0.05 * scatter(seed + 4, i);
        return {i, x: Math.cos(a) * d, y: Math.sin(a) * d * TILT, k: span(t, start, start + 0.48), size: r * 0.38};
    }).sort((a, b) => a.y - b.y);
    for (const p of pops) {
        if (p.k <= 0 || p.k >= 1) continue;
        const {x, y, k, size} = p;
        ctx.save();
        ctx.translate(x, y);
        scorch(ctx, size * 0.7, 0.6 * (1 - k));
        const ring = span(k, 0, 0.7);
        front(ctx, false, ring, size * 1.15, STRIKE, 1.3);
        const up = size * 1.1 * easeOut(k);
        if (k > 0.15)
            smoke(
                ctx,
                lump(seed + p.i, 4, size * (0.42 + 0.2 * k) * (1 - span(k, 0.7, 1) * 0.6), 0, -up),
                1 - span(k, 0.6, 1),
            );
        fire(ctx, lump(seed + p.i * 3, 4, size * 0.62 * easeOut(k / 0.2), 0, -up * 0.45), span(k, 0.12, 0.7), STRIKE);
        front(ctx, true, ring, size * 1.15, STRIKE, 1.3);
        ctx.restore();
    }
}

// Hypersonic: no fireball to speak of. A lance comes down the line of flight and throws a long wedge of land ahead of
// it. `aim` is the way it was flying, in radians clockwise from up the screen.
function lance(ctx, t, {r}, seed, aim) {
    const ahead = aim - Math.PI / 2;
    const dx = Math.cos(ahead);
    const dy = Math.sin(ahead) * TILT;
    landLight(ctx, r * 1.1, 0.8 * (1 - span(t, 0.05, 0.4)), STRIKE.glow);
    const k = span(t, 0.02, 0.62);
    // The wedge of thrown land, three tongues deep.
    const gone = span(t, 0.45, 1);
    for (const [len, wide, color, until] of [
        [1.42, 0.5, STRIKE.deep, 1],
        [1.18, 0.36, STRIKE.main, 0.8],
        [0.86, 0.2, WHITE, 0.5],
    ]) {
        const out = easeOut(t / 0.3) * r * len;
        const left = 1 - span(t, until * 0.45, until);
        if (left <= 0) continue;
        const from = r * len * span(t, until * 0.35, until) * 0.9;
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(dx * from, dy * from);
        const teeth = 5;
        for (let i = 0; i <= teeth * 2; i++) {
            const a = ahead + (i / (teeth * 2) - 0.5) * 2 * wide * left;
            const q = i % 2 ? from + (out - from) * (0.8 + 0.2 * scatter(seed, i)) : from + (out - from) * 0.56;
            ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q * TILT - r * 0.1 * (i % 2));
        }
        ctx.fill();
    }
    // A long low bank of dust left along the line.
    if (t > 0.16)
        smoke(
            ctx,
            Array.from({length: 9}, (_, i) => {
                const d = r * (0.06 + 0.115 * i) * (0.8 + 0.35 * easeOut(t));
                const size = r * (0.17 - 0.011 * i) * (0.75 + 0.5 * scatter(seed + 3, i));
                return [
                    dx * d,
                    dy * d - r * 0.12 * easeOut(t) - size * 0.3,
                    size * easeOut(span(t, 0.16, 0.45)) * (1 - gone * 0.5),
                ];
            }),
            1 - gone,
        );
    // The front leaves as two thin fast rings.
    for (const near of [false, true]) front(ctx, near, k, r * 0.78, STRIKE, 0.55);
    // The lance itself, thinning to nothing.
    const thin = 1 - span(t, 0.06, 0.42);
    if (thin > 0) {
        const back = r * 1.62;
        const tail = back * (1 - span(t, 0.1, 0.42));
        const px = -Math.sin(ahead);
        const py = Math.cos(ahead);
        for (const [w, color] of [
            [0.13, STRIKE.main],
            [0.06, WHITE],
        ]) {
            const half = r * w * thin;
            ctx.globalAlpha = 1;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(-Math.cos(ahead) * tail, -Math.sin(ahead) * tail);
            ctx.lineTo(px * half, py * half);
            ctx.lineTo(Math.cos(ahead) * r * 0.2, Math.sin(ahead) * r * 0.2);
            ctx.lineTo(-px * half, -py * half);
            ctx.fill();
        }
    }
    debris(ctx, t, 12, r * 1.35, seed, STRIKE, 0.28, [ahead, 1.5]);
}

// Thermonuclear: a white dome swallows the target, two fronts cross the land, and a mushroom climbs out and stays.
function nuclear(ctx, t, {r}, seed) {
    landLight(ctx, r * 1.12, 0.95 * (1 - span(t, 0.1, 0.62)), STRIKE.glow);
    scorch(ctx, r * 0.5 * easeOut(t / 0.2), 0.8 * (1 - span(t, 0.8, 1)));
    const one = span(t, 0.02, 0.4);
    const two = span(t, 0.16, 0.7);
    front(ctx, false, one, r, STRIKE, 0.8);
    front(ctx, false, two, r * 0.78, STRIKE, 0.9);

    const rise = easeOut(span(t, 0.08, 0.9));
    const gone = span(t, 0.84, 1);
    const alpha = 1 - gone;
    const capY = -r * (0.14 + 0.78 * rise);
    const capR = r * (0.26 + 0.24 * rise);
    const heat = span(t, 0.1, 0.72);
    // A thin ring of cloud round the column.
    const halo = span(t, 0.24, 0.62);
    if (t > 0.06) {
        // Dust drawn in along the land, then the stem, then the cap in front of it.
        const spread = r * (0.16 + 0.26 * easeOut(span(t, 0.06, 0.6)));
        const skirt = Array.from({length: 26}, (_, i) => {
            const a = i * 2.4;
            const d = spread * Math.sqrt((i + 1) / 26);
            const size = r * (0.07 + 0.07 * scatter(seed, i)) * (1 - gone * 0.4);
            return [Math.cos(a) * d, Math.sin(a) * d * TILT * 0.7 - size * 0.4, size];
        });
        smoke(ctx, skirt, alpha, ASH);
        const stem = Array.from({length: 15}, (_, i) => {
            const q = i / 14;
            const sway = (scatter(seed + 8, i) - 0.5) * r * 0.09;
            const size = 0.19 - 0.085 * Math.sin(q * Math.PI) + 0.03 * scatter(seed + 11, i);
            return [sway, capY * q, r * size * (0.55 + 0.45 * rise) * (1 - gone * 0.3)];
        });
        smoke(ctx, stem, alpha, ASH);
        front(ctx, false, halo, r * 0.6, DUST, 0.4, 0.3, capY * 0.55);
        smoke(ctx, stem.slice(3), alpha, ASH);
        if (heat < 1)
            fire(
                ctx,
                stem.map(([x, y, s]) => [x, y, s * 0.72]),
                0.3 + heat * 0.7,
                STRIKE,
            );
        // The underside of the cap rolls out wider than its crown.
        const roll = Array.from({length: 9}, (_, i) => {
            const a = (i / 8) * Math.PI;
            return [
                Math.cos(a) * capR * 0.92,
                capY + capR * (0.16 + 0.16 * Math.sin(a)),
                capR * (0.3 + 0.06 * scatter(seed + 2, i)),
            ];
        });
        smoke(ctx, roll, alpha, ASH);
        if (heat < 1)
            fire(
                ctx,
                roll.map(([x, y, s]) => [x * 0.9, y + s * 0.18, s * 0.7]),
                0.2 + heat * 0.8,
                STRIKE,
            );
        const crown = [
            [0, capY - capR * 0.22, capR * 0.66],
            ...Array.from({length: 7}, (_, i) => {
                const a = Math.PI + ((i + 0.5) / 7) * Math.PI;
                return [
                    Math.cos(a) * capR * 0.62,
                    capY + Math.sin(a) * capR * 0.46,
                    capR * (0.36 + 0.1 * scatter(seed + 6, i)),
                ];
            }),
        ];
        smoke(ctx, crown, alpha, ASH);
        const burn = span(t, 0.08, 0.5);
        if (burn < 1)
            fire(
                ctx,
                crown.map(([x, y, s]) => [x * 0.92, y, s * 0.94]),
                burn,
                STRIKE,
            );
    }
    front(ctx, true, halo, r * 0.6, DUST, 0.4, 0.3, capY * 0.55);
    front(ctx, true, one, r, STRIKE, 0.8);
    front(ctx, true, two, r * 0.78, STRIKE, 0.9);
    debris(ctx, span(t, 0, 0.6), 20, r * 0.95, seed, STRIKE, 0.4, [0, TAU], 0.7);

    const flash = 1 - span(t, 0.05, 0.17);
    if (flash > 0) {
        const s = r * 0.62 * easeOut(t / 0.05);
        ctx.globalAlpha = flash;
        for (const [q, color] of [
            [1, STRIKE.pale],
            [0.82, WHITE],
        ]) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.ellipse(0, 0, s * q, s * q, 0, Math.PI, TAU);
            ctx.ellipse(0, 0, s * q, s * q * TILT, 0, 0, Math.PI);
            ctx.fill();
        }
    }
}

// An interception is up in the air: a round shell of light with a crossed flare, pieces dropping out of it, and
// nothing on the land.
function intercept(ctx, t, {r}, seed) {
    const k = span(t, 0, 0.72);
    front(ctx, false, k, r, SHIELD, 0.9, 1);
    front(ctx, true, k, r, SHIELD, 0.9, 1);
    const puff = span(t, 0.12, 1);
    if (puff > 0)
        smoke(
            ctx,
            lump(seed + 9, 5, r * (0.24 + 0.16 * easeOut(puff)) * (1 - span(puff, 0.6, 1) * 0.5), 0, 0, 1),
            1 - span(puff, 0.45, 1),
        );
    fire(ctx, lump(seed, 5, r * 0.4 * easeOut(t / 0.16), 0, 0, 1), span(t, 0.05, 0.5), SHIELD);
    const flare = 1 - span(t, 0.08, 0.46);
    if (flare > 0) {
        const turn = 0.35 + scatter(seed, 1) * 0.5;
        for (const [size, w, color] of [
            [1.3, 0.1, SHIELD.main],
            [1.05, 0.055, WHITE],
        ]) {
            ctx.globalAlpha = 1;
            ctx.fillStyle = color;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const a = turn + (i / 8) * TAU;
                const d = i % 2 ? r * w * flare : r * size * easeOut(t / 0.1) * (i % 4 ? 0.62 : 1) * flare;
                ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
            }
            ctx.fill();
        }
    }
    for (let i = 0; i < 7; i++) {
        const q = span(t, 0.08, 0.7 + 0.3 * scatter(seed + 4, i));
        if (q <= 0 || q >= 1) continue;
        const a = (i / 7) * TAU + scatter(seed + 5, i);
        const x = Math.cos(a) * r * 0.72 * easeOut(q);
        const y = Math.sin(a) * r * 0.5 * easeOut(q) + r * 0.75 * q * q;
        const s = r * 0.075 * (1 - q * 0.6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = i % 2 ? SHIELD.main : WHITE;
        ctx.beginPath();
        ctx.moveTo(x, y - s * 1.5);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s * 1.5);
        ctx.lineTo(x - s, y);
        ctx.fill();
    }
}

// A bus letting its warheads go: one clean ring and the pieces leaving it.
function split(ctx, t, {r}, seed) {
    front(ctx, false, t, r, SHIELD, 0.7, 1);
    front(ctx, true, t, r, SHIELD, 0.7, 1);
    fire(ctx, [[0, 0, r * 0.34 * easeOut(t / 0.2)]], span(t, 0.05, 0.6), SHIELD);
    debris(ctx, t, 8, r, seed, SHIELD, 0.1);
}

function fizz(ctx, t, {r}, seed) {
    smoke(ctx, lump(seed, 4, r * (0.4 + 0.3 * easeOut(t)) * (1 - span(t, 0.6, 1) * 0.5), 0, 0, 1), 1 - span(t, 0.4, 1));
    fire(ctx, [[0, 0, r * 0.4 * easeOut(t / 0.2)]], span(t, 0.05, 0.5), DUST);
}

// The mark over a destroyed unit: four heavy corners slam in and a cross is struck through.
function kill(ctx, t, {r}) {
    const gone = 1 - span(t, 0.78, 1);
    const d = r * (1.3 - 0.62 * easeOut(t / 0.28));
    const arm = r * 0.34;
    ctx.globalAlpha = gone;
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
    ctx.strokeStyle = STRIKE.main;
    ctx.lineWidth = r * 0.12;
    for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ]) {
        ctx.beginPath();
        ctx.moveTo(x * (d - arm), y * d);
        ctx.lineTo(x * d, y * d);
        ctx.lineTo(x * d, y * (d - arm));
        ctx.stroke();
    }
    const c = r * 0.36;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = r * 0.15;
    for (const [k, dir] of [
        [easeOut(span(t, 0.2, 0.38)), 1],
        [easeOut(span(t, 0.3, 0.48)), -1],
    ]) {
        if (!k) continue;
        ctx.beginPath();
        ctx.moveTo(-c * dir, -c);
        ctx.lineTo((-c + 2 * c * k) * dir, -c + 2 * c * k);
        ctx.stroke();
    }
}

const PAINT = {
    hit: (ctx, t, spec, seed) => blast(ctx, t, spec, seed, false),
    destroy: (ctx, t, spec, seed) => blast(ctx, t, spec, seed, true),
    cluster,
    hypersonic: lance,
    nuclear,
    intercept,
    mirv: split,
    miss: fizz,
    kill,
};

// `aim` only matters to a hypersonic burst.
export function paintBurst(ctx, kind, t, seed, aim = 0.9) {
    const known = PAINT[kind] ? kind : "hit";
    PAINT[known](ctx, t, BURSTS[known], seed, aim);
}
