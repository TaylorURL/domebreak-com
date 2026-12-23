// Lights the globe with two CSS gradients: a halo behind the map canvas and a shade over it, under the
// markers. Both are only moved and scaled as the camera moves, so they cost the map nothing to draw.
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

const BOX = 800; // px the gradients are drawn at before scaling
const BOX_R = 320; // the globe's radius inside that box

const HALO = `radial-gradient(circle ${BOX}px at 50% 50%, transparent 39.6%, #9ecbff 40%, rgba(61,118,255,0.62) 40.7%, rgba(43,100,240,0.26) 43.4%, rgba(43,100,240,0.08) 47%, transparent 50%)`;
const SHADE = [
    `radial-gradient(circle ${BOX}px at 50% 50%, transparent 38.4%, rgba(158,203,255,0.5) 39.7%, transparent 40.1%)`,
    `radial-gradient(circle ${BOX}px at 34% 27%, rgba(158,203,255,0.1) 0%, transparent 34%)`,
    `radial-gradient(circle ${BOX}px at 36% 30%, transparent 34%, rgba(2,4,8,0.34) 56%, rgba(2,4,8,0.66) 70%)`,
].join(",");

// Screen radius of the globe: the horizon a camera sees from its height over a sphere.
function globeRadius(map) {
    const t = map.transform;
    const dist = t.cameraToCenterDistance;
    const r = t.worldSize / (2 * Math.PI) / Math.cos((map.getCenter().lat * Math.PI) / 180);
    return (dist * r) / Math.sqrt((dist + r) * (dist + r) - r * r);
}

function layer(background, clip) {
    const el = document.createElement("div");
    Object.assign(el.style, {
        position: "absolute",
        left: "0",
        top: "0",
        width: `${BOX}px`,
        height: `${BOX}px`,
        transformOrigin: "0 0",
        willChange: "transform",
        pointerEvents: "none",
        background,
        clipPath: clip || "",
    });
    return el;
}

export function startGlobeAtmosphere(map) {
    const box = map.getCanvasContainer();
    const canvas = map.getCanvas();
    const halo = layer(HALO);
    const shade = layer(SHADE, `circle(${BOX_R + 1}px at 50% 50%)`);
    box.insertBefore(halo, canvas);
    canvas.after(shade);
    canvas.style.position = "absolute";
    let shown = true;
    let placed = "";
    const show = (on) => {
        if (on === shown) return;
        shown = on;
        halo.style.display = shade.style.display = on ? "" : "none";
    };
    const place = () =>
        safeMap(map, () => {
            if (map.getProjection?.()?.type !== "globe") return show(false);
            // Everything comes from the camera; reading the page here would force a layout every frame.
            const r = globeRadius(map);
            const {width: w, height: h, padding, centerPoint: c} = map.transform;
            // Once the rim is past every corner there is only ground on screen.
            if (r * 0.86 > Math.hypot(w, h) / 2 + Math.abs(padding.left || 0) / 2) return show(false);
            show(true);
            const s = r / BOX_R;
            const t = `translate(${c.x - (BOX * s) / 2}px, ${c.y - (BOX * s) / 2}px) scale(${s})`;
            if (t === placed) return;
            placed = t;
            halo.style.transform = t;
            shade.style.transform = t;
        });
    map.on("render", place);
    place();
    return () => {
        safeMap(map, (m) => m.off("render", place));
        halo.remove();
        shade.remove();
    };
}
