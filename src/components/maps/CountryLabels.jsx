import {memo, useEffect, useReducer, useRef} from "react";
import {createPortal} from "react-dom";
import {occludedByGlobe} from "../../utils/geo/GeodesicUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

// Country names as HTML, because the map style has no fonts (this also works offline). Only nations at war
// get a name; small ones appear as the map zooms in, and all hide when zoomed in close.
const HIDE_ZOOM = 4.4;

// How far a name may move to clear the units over it, in lines of its own height and shares of its own width,
// nearest first.
const SHIFTS = [0, -1, 1, -2, 2, -3, 3, -4, 4]
    .flatMap((y) => [0, -0.3, 0.3, -0.6, 0.6, -0.9, 0.9].map((x) => [x, y]))
    .sort((a, b) => Math.hypot(a[0] * 4, a[1]) - Math.hypot(b[0] * 4, b[1]));
const CHAR_WIDTH = 0.56;
const CITY_CHAR_PX = 6.6;

const clear = (x, y, w, h, boxes) =>
    !boxes.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h) / 2);

// `room` lists the boxes units and badges take, as {lng, lat, dx, dy, w, h}. A name with no clear spot near it
// waits until there is one. `cities` are the map features of the cities named at this zoom, which it keeps off
// where it can.
function CountryLabels({map, labels, room, cities}) {
    // The shift each name last used, tried first so names don't hop about as units move.
    const shiftRef = useRef(new Map());
    const [, force] = useReducer((x) => x + 1, 0);
    useEffect(() => {
        if (!map) return;
        let raf = null;
        const h = () => {
            // coalesce MapLibre's many per-frame move/zoom events into one render
            if (raf != null) return;
            raf = requestAnimationFrame(() => {
                raf = null;
                force();
            });
        };
        map.on("move", h);
        map.on("zoom", h);
        return () => {
            if (raf != null) cancelAnimationFrame(raf);
            safeMap(map, (m) => {
                m.off("move", h);
                m.off("zoom", h);
            });
        };
    }, [map]);
    if (!map || !labels?.length) return null;
    const z = map.getZoom();
    if (z >= HIDE_ZOOM) return null;
    const fade = z > HIDE_ZOOM - 0.9 ? Math.max(0, (HIDE_ZOOM - z) / 0.9) : 1;
    const minW = Math.max(0, 1.9 - (z - 1.1) * 0.62); // smaller nations reveal as you zoom in
    const cont = map.getContainer();
    const W = cont.clientWidth,
        H = cont.clientHeight;
    const boxes = (room || [])
        .filter((r) => !occludedByGlobe(map, r.lng, r.lat))
        .map((r) => {
            const p = map.project([r.lng, r.lat]);
            return {x: p.x + r.dx, y: p.y + r.dy, w: r.w, h: r.h};
        });
    const names = (cities || [])
        .filter((f) => !occludedByGlobe(map, ...f.geometry.coordinates))
        .map((f) => {
            const p = map.project(f.geometry.coordinates);
            const w = f.properties.name.length * CITY_CHAR_PX + 24;
            return {x: p.x + w / 2 - 10, y: p.y, w, h: 20};
        });
    const out = [];
    for (const L of labels) {
        // Only belligerents are labeled — neutral/unplayed nations stay unnamed.
        if (!L.combat) continue;
        if (L.w < minW) continue;
        if (occludedByGlobe(map, L.lng, L.lat)) continue;
        const p = map.project([L.lng, L.lat]);
        if (p.x < -80 || p.y < -24 || p.x > W + 80 || p.y > H + 24) continue;
        const size = clamp((10 + L.w * 3) * (0.8 + (z - 1) * 0.1), 12, 19);
        const width = L.name.length * size * CHAR_WIDTH;
        const height = size * 1.25;
        const fits = ([sx, sy]) => clear(p.x + sx * width, p.y + sy * height, width, height, boxes);
        const last = shiftRef.current.get(L.iso);
        const best = ([sx, sy]) => clear(p.x + sx * width, p.y + sy * height, width, height, names);
        const shift =
            last && fits(last) && best(last) ? last : SHIFTS.find((s) => fits(s) && best(s)) || SHIFTS.find(fits);
        if (!shift) continue;
        shiftRef.current.set(L.iso, shift);
        const x = p.x + shift[0] * width;
        const y = p.y + shift[1] * height;
        boxes.push({x, y, w: width, h: height});
        out.push(
            <div
                key={L.iso}
                className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-cond tracking-[0.06em] [text-shadow:0_0_3px_#05080c,0_0_3px_#05080c] ${L.mine ? "font-semibold text-text" : "font-medium text-dim"}`}
                style={{left: x, top: y, fontSize: size, opacity: fade * 0.85}}
            >
                {L.name}
            </div>,
        );
    }
    // In the map's own marker layer, so units and explosions are drawn over the names.
    return createPortal(<div className="absolute inset-0 pointer-events-none">{out}</div>, map.getCanvasContainer());
}

export default memo(CountryLabels);
