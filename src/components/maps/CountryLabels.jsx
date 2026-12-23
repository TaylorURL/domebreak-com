import {useEffect, useReducer} from "react";
import {occludedByGlobe} from "../../utils/geo/GeodesicUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

// Country names as HTML, because the map style has no fonts (this also works offline). Only nations at war
// get a name; small ones appear as the map zooms in, and all hide when zoomed in close.
const HIDE_ZOOM = 4.3;

// `makePlacer` is optional: called once a draw, it returns place(x, y, w, h), which moves or drops a name.
export default function CountryLabels({map, labels, makePlacer}) {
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
    const place = makePlacer?.();
    const out = [];
    for (const L of labels) {
        // Only belligerents are labeled — neutral/unplayed nations stay unnamed.
        if (!L.combat) continue;
        if (L.w < minW) continue;
        if (occludedByGlobe(map, L.lng, L.lat)) continue;
        const p = map.project([L.lng, L.lat]);
        if (p.x < -80 || p.y < -24 || p.x > W + 80 || p.y > H + 24) continue;
        const size = clamp((10 + L.w * 6) * (0.72 + (z - 1) * 0.13), 12, 23);
        const move = place ? place(p.x, p.y, L.name.length * size * 0.54, size * 1.25) : [0, 0];
        if (!move) continue;
        out.push(
            <div
                key={L.iso}
                className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap tracking-[-0.01em] [text-shadow:0_1px_3px_rgba(4,6,11,0.95)] ${L.mine ? "font-semibold text-text" : "font-medium text-dim"}`}
                style={{left: p.x + move[0], top: p.y + move[1], fontSize: size, opacity: fade * (L.mine ? 1 : 0.85)}}
            >
                {L.name}
            </div>,
        );
    }
    return <div className="absolute inset-0 pointer-events-none z-2">{out}</div>;
}
