// Soft pictures for map effects (glows, fire, smoke), painted once on first use and reused. Drawing them
// up front replaces blur and shadow filters, which are too slow with a hundred effects on screen.
const cache = new Map();

function painted(key, size, paint) {
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = c.height = size;
    paint(c.getContext("2d"), size);
    cache.set(key, c);
    return c;
}

const rgbOf = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

function radial(ctx, size, stops) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
}

// A point of light: white at the center, `hex` around it, nothing at the edge.
export function glowSprite(hex) {
    return painted(`glow${hex}`, 96, (ctx, s) => {
        const c = rgbOf(hex);
        radial(ctx, s, [
            [0, "rgba(255,255,255,1)"],
            [0.1, "rgba(255,255,255,0.95)"],
            [0.2, css(c, 0.72)],
            [0.42, css(c, 0.24)],
            [0.7, css(c, 0.06)],
            [1, css(c, 0)],
        ]);
    });
}

// The wide light a burst throws on the ground and cloud around it.
export function lightSprite(hex) {
    return painted(`light${hex}`, 128, (ctx, s) => {
        const c = rgbOf(hex);
        radial(ctx, s, [
            [0, css(c, 0.7)],
            [0.25, css(c, 0.34)],
            [0.55, css(c, 0.1)],
            [1, css(c, 0)],
        ]);
    });
}

export function ringSprite(hex) {
    return painted(`ring${hex}`, 160, (ctx, s) => {
        const c = rgbOf(hex);
        radial(ctx, s, [
            [0, css(c, 0)],
            [0.6, css(c, 0)],
            [0.84, css(c, 0.16)],
            [0.92, css(c, 0.85)],
            [0.95, "rgba(255,255,255,0.9)"],
            [1, css(c, 0)],
        ]);
    });
}

// Smooth repeatable noise in 0..1, summed over four sizes.
function noise(seed) {
    const at = (x, y) => {
        const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
        return v - Math.floor(v);
    };
    const smooth = (x, y) => {
        const x0 = Math.floor(x),
            y0 = Math.floor(y);
        const fx = x - x0,
            fy = y - y0;
        const u = fx * fx * (3 - 2 * fx),
            v = fy * fy * (3 - 2 * fy);
        const top = at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u;
        const low = at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u;
        return top * (1 - v) + low * v;
    };
    return (x, y) =>
        smooth(x, y) * 0.5 + smooth(x * 2, y * 2) * 0.27 + smooth(x * 4, y * 4) * 0.15 + smooth(x * 8, y * 8) * 0.08;
}

// Fills a sprite from shade(heat, noise) -> [r, g, b, a 0..1], where heat falls from 1 at the center to 0
// at a ragged edge.
function billow(ctx, size, seed, rough, shade) {
    const n = noise(seed);
    const img = ctx.createImageData(size, size);
    const half = size / 2;
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const dx = (x - half) / half,
                dy = (y - half) / half;
            const v = n((x / size) * 5 + 3, (y / size) * 5 + 3);
            const heat = 1 - Math.hypot(dx, dy) * (1 + (v - 0.35) * rough) - 0.04;
            const i = (y * size + x) * 4;
            if (heat <= 0) continue;
            const [r, g, b, a] = shade(heat, v);
            img.data[i] = r;
            img.data[i + 1] = g;
            img.data[i + 2] = b;
            img.data[i + 3] = a * 255;
        }
    ctx.putImageData(img, 0, 0);
}

// Color stops [heat, r, g, b, a], coolest first.
function ramp(stops, h) {
    let i = 1;
    while (i < stops.length - 1 && h > stops[i][0]) i++;
    const a = stops[i - 1],
        b = stops[i];
    const t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])));
    return [1, 2, 3, 4].map((k) => a[k] + (b[k] - a[k]) * t);
}

const FIRE = [
    [0, 90, 28, 30, 0],
    [0.12, 140, 48, 44, 0.75],
    [0.3, 224, 87, 79, 0.95],
    [0.48, 255, 196, 170, 1],
    [0.66, 255, 240, 220, 1],
    [1, 255, 255, 255, 1],
];
const COLD_FIRE = [
    [0, 30, 70, 130, 0],
    [0.14, 61, 118, 255, 0.6],
    [0.36, 158, 203, 255, 0.95],
    [0.6, 232, 244, 255, 1],
    [1, 255, 255, 255, 1],
];

// `cold` is the pale blue burst of an interception; the other is a ground strike.
export function fireSprite(seed, cold = false) {
    return painted(`fire${seed}${cold}`, 128, (ctx, s) =>
        billow(ctx, s, seed, 1.5, (h, v) => ramp(cold ? COLD_FIRE : FIRE, Math.min(1, h * 1.35 * (0.55 + v)))),
    );
}

export function smokeSprite(seed) {
    return painted(`smoke${seed}`, 128, (ctx, s) =>
        billow(ctx, s, seed, 1.7, (h, v) => {
            const lit = 34 + v * 92;
            return [lit, lit * 1.08, lit * 1.24, Math.min(0.88, h * 2.4) * (0.45 + v * 0.75)];
        }),
    );
}

// Streaks thrown out from a hit, longest at fixed angles so no two neighbors match.
export function sparkSprite(hex) {
    return painted(`spark${hex}`, 160, (ctx, s) => {
        const c = rgbOf(hex);
        ctx.translate(s / 2, s / 2);
        for (let i = 0; i < 22; i++) {
            const len = (0.45 + ((i * 7) % 11) / 20) * (s / 2);
            ctx.save();
            ctx.rotate(i * 2.39996);
            const g = ctx.createLinearGradient(len * 0.4, 0, len, 0);
            g.addColorStop(0, css(c, 0));
            g.addColorStop(0.8, css(c, 0.9));
            g.addColorStop(1, "rgba(255,255,255,1)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(len * 0.4, 0);
            ctx.lineTo(len * 0.97, -1.1);
            ctx.lineTo(len, 0);
            ctx.lineTo(len * 0.97, 1.1);
            ctx.fill();
            ctx.restore();
        }
    });
}

// The same sprite as an address an <img> or CSS background can use.
export function spriteURL(sprite) {
    if (!sprite._url) sprite._url = sprite.toDataURL("image/png");
    return sprite._url;
}
