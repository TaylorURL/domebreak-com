// A moving unit's on-screen heading in degrees (0 = up), correct on the globe and the flat map.
import {useCallback, useRef} from "react";
import {screenHeadingDeg, unwrapLng} from "../../utils/geo/GeoUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

export function useUnitHeading(mapRef) {
    const rotMemo = useRef({});
    // useCallback so the returned closure can sit in memo/dep chains without
    // invalidating them every render (mapRef is a stable ref).
    return useCallback(
        (u) => {
            // Most units have no course, so return early before touching the map.
            if (!u.face) return null;
            const m = mapRef.current;
            let deg = null;
            safeMap(m, (mm) => {
                const a = mm.project([u.lng, u.lat]);
                // Unwrap the longitude so a ship crossing the dateline doesn't snap east or west for a tick.
                const b = mm.project([unwrapLng(u.face.lng, u.lng), u.face.lat]);
                if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.6) deg = screenHeadingDeg(b.x - a.x, b.y - a.y);
            });
            // When zoomed out too far to measure an angle, keep the last one so the tick doesn't jitter.
            if (deg == null && rotMemo.current[u.id] != null) deg = rotMemo.current[u.id];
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
