import {interpGC} from "@game/utils/geo/GeodesicUtility.js";
import {THREATS} from "../../constants/landing/HeroSceneConstants.js";

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const easeOut = (t) => 1 - (1 - t) * (1 - t);

// Precomputed intercept / impact geometry and the moment each detonation fires.
export const EVENTS = THREATS.map((th) => {
    if (th.kill) {
        const at = interpGC(th.from[0], th.from[1], th.to[0], th.to[1], th.kill.at);
        return {id: th.id, kind: "intercept", time: th.t0 + th.dur * th.kill.at, lng: at[0], lat: at[1]};
    }
    return {id: th.id, kind: "hit", time: th.t0 + th.dur, lng: th.to[0], lat: th.to[1]};
});

// Every missile and interceptor in the air at loop time `st`, in the shape SkyLayer draws.
export function threatsAt(st) {
    const projectiles = [],
        interceptors = [];
    for (const th of THREATS) {
        const local = st - th.t0;
        if (local < 0) continue;
        const endP = th.kill ? th.kill.at : 1;
        if (local <= th.dur * endP + 0.05) {
            projectiles.push({
                id: th.id,
                type: th.p,
                warhead: th.w,
                progress: clamp(local / th.dur, 0.001, endP),
                fromLng: th.from[0],
                fromLat: th.from[1],
                toLng: th.to[0],
                toLat: th.to[1],
            });
        }
        if (th.kill) {
            const kT = th.dur * th.kill.at,
                s = kT - th.kill.lead;
            if (local >= s && local <= kT) {
                const f = clamp((local - s) / th.kill.lead, 0, 1);
                const kp = interpGC(th.from[0], th.from[1], th.to[0], th.to[1], th.kill.at);
                const b = th.kill.bat;
                const cur = interpGC(b[0], b[1], kp[0], kp[1], f);
                const prev = interpGC(b[0], b[1], kp[0], kp[1], Math.max(0, f - 0.06));
                interceptors.push({
                    id: th.id,
                    srcType: th.kill.type === "thaad" ? "thaad" : "",
                    fromLng: b[0],
                    fromLat: b[1],
                    toLng: kp[0],
                    toLat: kp[1],
                    lng: cur[0],
                    lat: cur[1],
                    pLng: prev[0],
                    pLat: prev[1],
                    altNorm: easeOut(f) * 0.82,
                });
            }
        }
    }
    return {projectiles, interceptors};
}
