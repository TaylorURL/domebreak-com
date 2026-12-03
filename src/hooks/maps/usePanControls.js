// Moves the camera while a pan key is held, as a chain of short eases. Panning every frame would reload
// tiles 60 times a second and stutter; short eases do that heavy work about once a second.
import {useEffect} from "react";
import {isTyping, keyToken} from "../../utils/keybindings/KeybindingUtility.js";
import {PAN_LAT_LIMIT, PAN_PX_PER_SEC} from "../../constants/games/GameConstants.js";
import {clampSym} from "../../utils/math/MathUtility.js";

export function usePanControls({globe, overlayOpen, K, mapRef}) {
    useEffect(() => {
        const dir = {[K.panUp]: "up", [K.panLeft]: "left", [K.panDown]: "down", [K.panRight]: "right"};
        const held = new Set();
        const SEG_MS = 800; // ease-segment length; the next starts just before it ends so motion never idles
        let timer = 0,
            curKey = "";
        const vec = () => [
            (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0),
            (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0),
        ];
        const runSeg = () => {
            const m = mapRef.current;
            const [dx, dy] = vec();
            curKey = `${dx},${dy}`;
            if (!m || (!dx && !dy)) {
                timer = 0;
                m?.stop(); // nothing held: settle once, like releasing a drag
                return;
            }
            const len = Math.hypot(dx, dy);
            const nx = dx / len,
                ny = dy / len;
            const distPx = (PAN_PX_PER_SEC * SEG_MS) / 1000;
            if (globe) {
                // On the globe, move the center in degrees, since panBy drifts toward the poles. Left and
                // right use degPerPxLat / cos(lat); measuring a pixel sideways flips near a pole.
                const c = m.getCenter();
                const pc = m.project(c);
                const ref = 10;
                const degPerPxLat = (c.lat - m.unproject([pc.x, pc.y + ref]).lat) / ref;
                const cosLat = Math.max(Math.cos((c.lat * Math.PI) / 180), 0.01);
                const degPerPxLng = degPerPxLat / cosLat;
                const lat = clampSym(c.lat - ny * distPx * degPerPxLat, PAN_LAT_LIMIT);
                m.easeTo({center: [c.lng + nx * distPx * degPerPxLng, lat], duration: SEG_MS, easing: (t) => t});
            } else {
                // On the flat map, work out panBy's target by hand so latitude can be clamped to
                // PAN_LAT_LIMIT; past the map's edge it stutters.
                const c = m.getCenter();
                const pc = m.project(c);
                const dest = m.unproject([pc.x + nx * distPx, pc.y + ny * distPx]);
                const lat = clampSym(dest.lat, PAN_LAT_LIMIT);
                m.easeTo({center: [dest.lng, lat], duration: SEG_MS, easing: (t) => t});
            }
            timer = setTimeout(runSeg, SEG_MS - 60); // slight overlap → seamless continuous motion
        };
        // (Re)start the segment chain only when the held direction actually changes
        // (keydown auto-repeat and unrelated keys are no-ops).
        const refresh = () => {
            const [dx, dy] = vec();
            if (`${dx},${dy}` === curKey && timer) return;
            if (timer) clearTimeout(timer);
            timer = 0;
            runSeg();
        };
        const dn = (e) => {
            if (e.repeat || overlayOpen || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
            const d = dir[keyToken(e)];
            if (d) {
                held.add(d);
                e.preventDefault();
                refresh();
            }
        };
        const up = (e) => {
            const d = dir[keyToken(e)];
            if (d) {
                held.delete(d);
                refresh();
            }
        };
        const clear = () => {
            held.clear();
            if (timer) clearTimeout(timer);
            timer = 0;
            curKey = "";
            mapRef.current?.stop();
        };
        window.addEventListener("keydown", dn);
        window.addEventListener("keyup", up);
        window.addEventListener("blur", clear);
        return () => {
            window.removeEventListener("keydown", dn);
            window.removeEventListener("keyup", up);
            window.removeEventListener("blur", clear);
            if (timer) clearTimeout(timer);
            // The map loads later, so read the ref now rather than at setup, when it could be null.
            // eslint-disable-next-line react-hooks/exhaustive-deps
            mapRef.current?.stop();
        };
    }, [globe, overlayOpen, K.panUp, K.panLeft, K.panDown, K.panRight, mapRef]);
}
