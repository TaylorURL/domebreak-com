import {useEffect, useMemo, useReducer} from "react";
import {createPortal} from "react-dom";
import {occludedByGlobe} from "../../utils/geo/GeodesicUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {nudgeLabel} from "../../utils/maps/LabelNudgeUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

// Country names as HTML, because the map style has no fonts (this also works offline). Only nations at war
// get a name; small ones appear as the map zooms in, and all hide when zoomed in close.
// They sit inside the map, so unit marks and blasts draw over them.
const HIDE_ZOOM = 4.4;
// Named here because MapLibre sets its own font on everything inside the map.
const FONT = "var(--display, var(--sans, sans-serif))";

const sizeOf = (L, z) => clamp((10 + L.w * 6) * (0.72 + (z - 1) * 0.13), 9, 30);

// `avoid` lists the unit marks on the map, as {lng, lat}, for names to keep clear of.
export default function CountryLabels({map, labels, avoid}) {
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
    // Settled once per quarter zoom step and unit count, so a name holds still while the map moves.
    const step = map ? Math.round(map.getZoom() * 4) : 0;
    const nudges = useMemo(() => {
        const out = new Map();
        if (!map || !labels || !avoid?.length || step / 4 >= HIDE_ZOOM) return out;
        const marks = avoid.filter((u) => !occludedByGlobe(map, u.lng, u.lat)).map((u) => map.project([u.lng, u.lat]));
        for (const L of labels)
            if (L.combat && !occludedByGlobe(map, L.lng, L.lat))
                out.set(L.iso, nudgeLabel(map.project([L.lng, L.lat]), L.name, sizeOf(L, map.getZoom()), marks));
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, labels, avoid?.length, step]);
    if (!map || !labels?.length) return null;
    const z = map.getZoom();
    if (z >= HIDE_ZOOM) return null;
    const fade = z > HIDE_ZOOM - 0.9 ? Math.max(0, (HIDE_ZOOM - z) / 0.9) : 1;
    const minW = Math.max(0, 1.9 - (z - 1.1) * 0.62); // smaller nations reveal as you zoom in
    const cont = map.getContainer();
    const W = cont.clientWidth,
        H = cont.clientHeight;
    const out = [];
    for (const L of labels) {
        // Only belligerents are labeled — neutral/unplayed nations stay unnamed.
        if (!L.combat) continue;
        if (L.w < minW) continue;
        if (occludedByGlobe(map, L.lng, L.lat)) continue;
        const p = map.project([L.lng, L.lat]);
        if (p.x < -80 || p.y < -24 || p.x > W + 80 || p.y > H + 24) continue;
        const size = sizeOf(L, z);
        const [dx, dy] = nudges.get(L.iso) || [0, 0];
        out.push(
            <div
                key={L.iso}
                className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap tracking-[-0.01em] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)] ${L.mine ? "font-semibold text-text" : "font-medium text-dim"}`}
                style={{left: p.x + dx, top: p.y + dy, fontSize: size, opacity: fade * (L.mine ? 1 : 0.85)}}
            >
                {L.name}
            </div>,
        );
    }
    return createPortal(
        <div className="absolute inset-0 pointer-events-none" style={{fontFamily: FONT}}>
            {out}
        </div>,
        map.getCanvasContainer(),
    );
}
