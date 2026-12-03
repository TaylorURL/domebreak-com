// A moving unit's on-screen heading in degrees (0 = up), correct on the globe and the flat map.
// Some still units get a fixed angle instead.
import {useCallback, useRef} from "react";
import {screenHeadingDeg, unwrapLng} from "../../utils/geo/GeoUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";
import {UNITS} from "../../constants/units/UnitConstants.js";

// Fixed sprite cant for static assets on the map (airstrip reads as a diagonal
// runway — angled the opposite way from the naval hulls in the arsenal).
const ROT_STATIC = {airstrip: 42};
// Icons drawn from the side, and submarines, would tip over if turned to their heading, so they stay
// upright. Top-down icons still turn.
const ROT_UPRIGHT = new Set([
    "infantry",
    "launcher",
    "artillery",
    "mshorad",
    ...Object.keys(UNITS).filter((t) => UNITS[t].submarine),
]);

export function useUnitHeading(mapRef) {
    const rotMemo = useRef({});
    // useCallback so the returned closure can sit in memo/dep chains without
    // invalidating them every render (mapRef is a stable ref).
    return useCallback(
        (u) => {
            if (ROT_UPRIGHT.has(u.type)) return null; // fixed-orientation icon — never rotate to heading
            // Most units never rotate, so return early before touching the map.
            if (!u.face && ROT_STATIC[u.type] === undefined) return null;
            const m = mapRef.current;
            let deg = ROT_STATIC[u.type] ?? null;
            if (u.face)
                safeMap(m, (mm) => {
                    const a = mm.project([u.lng, u.lat]);
                    // Unwrap the longitude so a ship crossing the dateline doesn't snap east or west for a tick.
                    const b = mm.project([unwrapLng(u.face.lng, u.lng), u.face.lat]);
                    if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.6) deg = screenHeadingDeg(b.x - a.x, b.y - a.y);
                });
            // When zoomed out too far to measure an angle, keep the last one so the icon doesn't jitter.
            if (deg == null && u.face && rotMemo.current[u.id] != null) deg = rotMemo.current[u.id];
            if (deg == null) {
                delete rotMemo.current[u.id];
                return null;
            }
            // Unwrap: pick the representation nearest the last shown angle so the
            // 170ms CSS rotation transition never takes the long way around.
            const prev = rotMemo.current[u.id];
            if (prev != null) deg = unwrapLng(deg, prev);
            rotMemo.current[u.id] = deg;
            if (Object.keys(rotMemo.current).length > 600) rotMemo.current = {[u.id]: deg};
            return deg;
        },
        [mapRef],
    );
}
