// What surrounds the planet: stars behind it, a blue rim of air around it, and the line between day and night.
// None of it repaints on its own; it only follows the camera.
import {safeMap} from "../../utils/maps/SafeMapUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";

// Where the default view puts its dawn: this many degrees east of the place the camera starts on, so home is
// at night with its cities lit and the daylight shows along the eastern edge.
const DAWN_EAST = 52;
const SUN_TILT = 12; // degrees north of the equator the sun stands over
const SHADE_PX = 256;

const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};

// The day and night wash as a picture in the map's own projection.
export function nightShade(homeLng) {
    const c = document.createElement("canvas");
    c.width = c.height = SHADE_PX;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(SHADE_PX, SHADE_PX);
    const rad = Math.PI / 180;
    const sun = (homeLng + DAWN_EAST + 90) * rad;
    const sinTilt = Math.sin(SUN_TILT * rad),
        cosTilt = Math.cos(SUN_TILT * rad);
    for (let y = 0; y < SHADE_PX; y++) {
        const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / SHADE_PX)));
        for (let x = 0; x < SHADE_PX; x++) {
            const lng = ((x + 0.5) / SHADE_PX) * 2 * Math.PI - Math.PI;
            const up = Math.sin(lat) * sinTilt + Math.cos(lat) * cosTilt * Math.cos(lng - sun);
            const day = smooth(-0.06, 0.5, up);
            const night = 1 - smooth(-0.32, 0.04, up);
            const i = (y * SHADE_PX + x) * 4;
            // Day is a pale wash and night a dark one, so they never overlap in one pixel.
            const lit = day > 0.001;
            img.data[i] = lit ? 126 : 2;
            img.data[i + 1] = lit ? 168 : 5;
            img.data[i + 2] = lit ? 226 : 13;
            img.data[i + 3] = 255 * (lit ? day * 0.17 : night * 0.2);
        }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL("image/png");
}

// Turns the planet so night falls over the given longitude.
export function setNightOver(map, lng) {
    safeMap(map, (m) => m.getSource("night")?.updateImage({url: nightShade(lng)}));
}

function starField() {
    const c = document.createElement("canvas");
    const W = (c.width = 1024),
        H = (c.height = 1024);
    const ctx = c.getContext("2d");
    let s = 11;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 620; i++) {
        const big = rnd() > 0.95;
        ctx.globalAlpha = big ? 0.85 : 0.14 + rnd() * 0.42;
        ctx.fillStyle = rnd() > 0.7 ? "#9ecbff" : "#ffffff";
        ctx.beginPath();
        ctx.arc(rnd() * W, rnd() * H, big ? 1.1 : 0.35 + rnd() * 0.45, 0, Math.PI * 2);
        ctx.fill();
    }
    return c.toDataURL("image/png");
}

// The rim is one gradient box scaled to the planet, so following the camera costs a transform.
const BOX = 1000;
const EDGE = 0.8; // the planet's edge, as a share of the box's half width
const at = (r) => `${(r * EDGE * 100).toFixed(2)}%`;
const RIM = `radial-gradient(circle closest-side, transparent ${at(0.8)}, rgba(61,118,255,0.05) ${at(0.91)}, rgba(95,168,255,0.2) ${at(0.98)}, rgba(158,203,255,0.7) ${at(0.998)}, rgba(95,168,255,0.4) ${at(1.004)}, rgba(61,118,255,0.15) ${at(1.022)}, rgba(61,118,255,0.045) ${at(1.07)}, transparent ${at(1.18)})`;
// Brighter toward the sunrise in the east, faint on the night side.
const RIM_SHADE = "linear-gradient(80deg, rgba(0,0,0,0.38) 15%, #000 85%)";

export function startAtmosphere(map) {
    if (!map) return () => {};
    const box = map.getContainer();
    box.style.background = `#04060b url(${starField()})`;
    const rim = document.createElement("div");
    rim.setAttribute("aria-hidden", "true");
    rim.style.cssText = `position:absolute;left:0;top:0;width:${BOX}px;height:${BOX}px;margin:${-BOX / 2}px 0 0 ${-BOX / 2}px;pointer-events:none;background:${RIM};mask-image:${RIM_SHADE};will-change:transform;display:none`;
    // Right after the map's own canvas, so every marker still sits on top of it.
    map.getCanvas().after(rim);

    let last = "";
    // The size is kept, because reading it back every frame makes the browser lay out the whole page again.
    let w = box.clientWidth,
        h = box.clientHeight;
    const measure = () => {
        w = box.clientWidth;
        h = box.clientHeight;
        follow();
    };
    const follow = () =>
        safeMap(map, (m) => {
            const globe = m.getProjection?.()?.type === "globe";
            const {lng, lat} = m.getCenter();
            // The planet grows with latitude to match the flat map's scale, and the camera stands 1.5 screen
            // heights off its surface.
            const R = (512 * 2 ** m.getZoom()) / (2 * Math.PI) / Math.cos((clamp(lat, -85, 85) * Math.PI) / 180);
            const d = 1.5 * h;
            const r = (d * R) / Math.sqrt((d + R) ** 2 - R ** 2);
            const p = m.project([lng, lat]);
            const show = globe && r * 0.9 < Math.hypot(w, h) / 2 + Math.hypot(p.x - w / 2, p.y - h / 2);
            const t = show ? `translate(${p.x}px,${p.y}px) scale(${(r / EDGE / (BOX / 2)).toFixed(4)})` : "";
            if (t === last) return;
            last = t;
            rim.style.display = show ? "" : "none";
            if (show) rim.style.transform = t;
        });
    const FOLLOWED = ["move", "projectiontransition", "idle"];
    map.on("resize", measure);
    for (const e of FOLLOWED) map.on(e, follow);
    follow();
    return () => {
        safeMap(map, (m) => {
            m.off("resize", measure);
            for (const e of FOLLOWED) m.off(e, follow);
        });
        rim.remove();
    };
}
