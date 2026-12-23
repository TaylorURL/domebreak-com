// A globe over Washington with one unit's reach drawn on it to scale. Changing the unit moves
// the camera in or out, from one city's surroundings to the whole planet.
import {geoDest} from "@game/utils/geo/GeodesicUtility.js";
import theater from "../../constants/maps/TheaterMap.json";
import world from "../../constants/maps/WorldMap.json";
import {GLOBE_COLORS as C} from "../../constants/globe/GlobeColorConstants.js";
import {createCamera} from "../../utils/globe/GlobeCameraUtility.js";
import {readOutlines} from "../../utils/globe/CoastlineUtility.js";
import {paintGlobe} from "../../utils/globe/GlobePaintUtility.js";

const EARTH_KM = 6371;
const HOME = [-77.04, 38.9];
const THEATER_BOX = [-130, 12, -48, 84];
// Shown around a unit with no reach.
const LOCAL_KM = 900;
const MOVE_MS = 520;
// Past this the ring is on the far side, so the whole globe is in reach.
const HALF_WORLD_KM = 10000;

export function createReachGlobe({canvas, calm}) {
    const ctx = canvas.getContext("2d");
    const near = readOutlines(theater);
    const close = new Set(near.map((n) => n.iso));
    const nations = [
        ...readOutlines(world).filter((n) => !close.has(n.iso)),
        ...near.map((n) => ({...n, cut: THEATER_BOX})),
    ];
    // The coarse outlines alone do for a view of the whole planet.
    const farNations = readOutlines(world);
    const camera = createCamera({lng: HOME[0], lat: HOME[1] - 6, distanceKm: 30000});

    let reach = null;
    let radius = 0;
    let frame = 0;

    // The globe's radius in px that puts this reach at a comfortable size on the canvas.
    function radiusFor(km, h) {
        const angle = Math.min(Math.PI / 2, (km || LOCAL_KM) / EARTH_KM);
        return Math.min(h * 7, Math.max(h * 0.45, (h * 0.33) / Math.sin(angle)));
    }

    function draw() {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        camera.frameGlobe(w / 2, h / 2, radius || radiusFor(reach?.km, h));
        const wide = radius < h * 1.2;
        // Close in, the point of interest is Washington, not the middle of the globe.
        const [hx, hy] = camera.project(...HOME);
        const pull = Math.min(1, Math.max(0, (radius / h - 0.45) / 0.6));
        camera.frameGlobe(w / 2 - (hx - w / 2) * pull, h / 2 - (hy - h / 2) * pull, radius);
        paintGlobe(ctx, camera, {
            nations: wide ? farNations : nations,
            ownIso: "USA",
            width: w,
            height: h,
            weight: wide ? 0.55 : 0.85,
            step: wide ? 15 : 5,
        });
        const [x, y] = camera.project(...HOME);
        if (reach?.orbit) drawOrbit();
        if (reach) {
            const all = reach.km >= HALF_WORLD_KM;
            const ring = (km) => {
                const path = new Path2D();
                for (let i = 0; i < 120; i++) {
                    const [px, py] = camera.projectGround(...geoDest(...HOME, km, i * 3));
                    if (i) path.lineTo(px, py);
                    else path.moveTo(px, py);
                }
                path.closePath();
                return path;
            };
            let area;
            if (all) {
                area = new Path2D();
                camera.horizon().forEach(([px, py], i) => (i ? area.lineTo(px, py) : area.moveTo(px, py)));
                area.closePath();
            } else area = ring(reach.km);
            const zone = new Path2D(area);
            if (reach.minKm) zone.addPath(ring(reach.minKm));
            ctx.fillStyle = "rgba(158, 203, 255, 0.2)";
            ctx.fill(zone, "evenodd");
            ctx.strokeStyle = C.friendly;
            ctx.lineWidth = 2;
            ctx.stroke(area);
            if (reach.minKm) {
                ctx.setLineDash([3, 4]);
                ctx.lineWidth = 1.3;
                ctx.stroke(ring(reach.minKm));
                ctx.setLineDash([]);
            }
        }
        ctx.fillStyle = C.token;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, 7);
        ctx.fill();
        ctx.stroke();
    }

    // The line of latitude a satellite passes over, on the side of the globe that faces the page.
    function drawOrbit() {
        ctx.beginPath();
        let drawing = false;
        for (let i = 0; i <= 180; i++) {
            const lng = HOME[0] - 180 + i * 2;
            if (camera.isHidden(lng, HOME[1])) {
                drawing = false;
                continue;
            }
            const [px, py] = camera.projectGround(lng, HOME[1]);
            if (drawing) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
            drawing = true;
        }
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = C.friendly;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
    }

    function show(next) {
        const h = canvas.clientHeight;
        const from = radius;
        const to = radiusFor(next?.km, h);
        reach = next;
        cancelAnimationFrame(frame);
        if (!from || calm) {
            radius = to;
            draw();
            return;
        }
        const start = performance.now();
        const move = (now) => {
            const t = Math.min(1, (now - start) / MOVE_MS);
            const eased = 1 - (1 - t) ** 3;
            // Even steps of scale rather than of size, so zooming feels steady.
            radius = from * (to / from) ** eased;
            draw();
            if (t < 1) frame = requestAnimationFrame(move);
        };
        frame = requestAnimationFrame(move);
    }

    const watcher = new ResizeObserver(() => {
        if (!radius) return;
        radius = radiusFor(reach?.km, canvas.clientHeight);
        draw();
    });
    watcher.observe(canvas);

    return {
        show,
        destroy() {
            cancelAnimationFrame(frame);
            watcher.disconnect();
        },
    };
}
