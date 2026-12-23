// Paints each kind of missile, interceptor and countdown label once, nose up, so the sky can copy them onto
// its canvas every frame instead of moving a page element for each.
const BOX = 56;
const cache = new Map();

function bake(key, width, height, draw) {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const id = `${key}@${ratio}`;
    let sprite = cache.get(id);
    if (sprite) return sprite;
    const image = document.createElement("canvas");
    image.width = Math.ceil(width * ratio);
    image.height = Math.ceil(height * ratio);
    const ctx = image.getContext("2d");
    ctx.scale(ratio, ratio);
    draw(ctx);
    sprite = {image, width, height};
    cache.set(id, sprite);
    return sprite;
}

function glow(ctx, x, y, r, color, alpha) {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, color);
    fill.addColorStop(1, `${color}00`);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
}

function shape(ctx, points, fill, edge) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
}

// Half-outlines from nose to tail; the other half is the mirror. All sit around the sprite's center.
const BODY = {
    standard: [
        [0, -10],
        [2.6, -4],
        [2.6, 4],
        [5.4, 9],
        [0, 6.4],
    ],
    cluster: [
        [0, -10],
        [3.8, -5],
        [3.8, 4],
        [6, 9],
        [0, 6.4],
    ],
    hgv: [
        [0, -12],
        [5.2, 8],
        [0, 4.8],
    ],
    thermo: [
        [0, -12],
        [4, -5],
        [4, 4.5],
        [7.4, 11],
        [0, 7.6],
    ],
    bomb: [
        [0, -6],
        [2.6, -2],
        [2, 3],
        [3.4, 6],
        [0, 4.6],
    ],
    a2a: [
        [0, -7],
        [1.5, -3],
        [1.5, 3],
        [3.2, 6],
        [0, 4.4],
    ],
    sub: [
        [0, -6.5],
        [2.8, 5],
        [0, 3],
    ],
    dart: [
        [0, -7],
        [1.7, -1],
        [3.6, 6],
        [0, 3.8],
    ],
    heavydart: [
        [0, -9],
        [2.2, -2],
        [4.8, 8],
        [0, 5],
    ],
};
const mirrored = (half) => [
    ...half,
    ...half
        .slice(1, -1)
        .reverse()
        .map(([x, y]) => [-x, y]),
];

export function missileSprite(kind, side, color) {
    return bake(`m|${kind}|${side}`, BOX, BOX, (ctx) => {
        const c = BOX / 2;
        const body = mirrored(BODY[kind] || BODY.standard);
        const small = kind === "sub" || kind === "a2a" || kind === "bomb" || kind === "dart";
        glow(ctx, c, c, small ? 13 : 26, color, 0.55);
        glow(ctx, c, c + (small ? 6 : 10), small ? 7 : 12, "#ffffff", 0.75);
        ctx.translate(c, c);
        shape(ctx, body, "#ffffff", color);
        if (kind === "cluster") {
            ctx.fillStyle = color;
            for (const y of [-3.4, -0.4, 2.6]) ctx.fillRect(-3.6, y, 7.2, 1.1);
        }
        if (kind === "thermo" || kind === "thermomirv") {
            ctx.fillStyle = color;
            ctx.fillRect(-3.8, -2.6, 7.6, 2.6);
        }
    });
}

const LABEL_H = 18;

// Seconds left, in the figures font on a dark plate, so it reads over fire and city names.
export function countdownSprite(text, color) {
    const width = 12 + text.length * 7.4;
    return bake(`t|${text}|${color}`, width, LABEL_H, (ctx) => {
        ctx.fillStyle = "rgba(5,8,12,0.86)";
        ctx.fillRect(0, 0, width, LABEL_H);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 2, LABEL_H);
        ctx.fillStyle = "#ffffff";
        ctx.font = '600 12px "IBM Plex Mono", monospace';
        ctx.textBaseline = "middle";
        ctx.fillText(text, 6, LABEL_H / 2 + 0.5);
    });
}
