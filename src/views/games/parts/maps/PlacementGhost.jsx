// The cursor position lives here, not in GameView, so a mouse move doesn't re-render the
// whole map. GameView calls update() and clear() through the ref.
import {forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState} from "react";
import {Layer, Marker, Source} from "react-map-gl/maplibre";
import {COAST_KM, radarRangeOf, UNITS} from "../../../../models/worlds/World.js";
import {circle, geoCircle, GEODESIC_MAX_KM} from "../../../../utils/geo/GeodesicUtility.js";
import {prefersReducedMotion} from "../../../../services/animation/AnimationFrameService.js";
import {loadSettings} from "../../../../services/settings/SettingsService.js";

// Rebuilding the ring is costly, so updates are capped to this interval. A last update
// still lands it on the final cursor spot.
const GHOST_MS = 33;
// Caps the ring's points, since circle() can use up to 360 and an aiming ring doesn't need them.
const GHOST_MAX_STEPS = 112;
// One turn every twenty seconds: slow, but the dashes still visibly move.
const GHOST_TURNS_PER_S = 0.05;
// Rotation refresh. The ring only re-tessellates this often, which is the same
// budget a moving cursor already spends on it.
const SPIN_MS = 50;
// Inner ring, as a fraction of the reach being previewed.
const GHOST_INNER_FRAC = 0.45;
// White for a valid spot, red for an invalid one. Literal hex, since MapLibre can't read
// CSS variables.
const GHOST_OK = "#ffffff";
const GHOST_BAD = "#e0574f";

// Draws rings the same way as useLiveLayers, so this ring matches a selected unit's ring.
const coverageRing = (globe, lng, lat, km, steps, innerKm = 0) =>
    (globe && km <= GEODESIC_MAX_KM ? geoCircle : circle)(lng, lat, km, steps, innerKm, GHOST_MAX_STEPS);

// Rotates a ring by `turn` (0..1) by shifting along its points. Rings over a pole aren't
// simple loops, so they are returned unturned.
function spinRing(feature, lat, km, turn) {
    const t = ((turn % 1) + 1) % 1;
    if (!t) return feature;
    if (Math.abs(lat) + km / 111.19 >= 89) return feature;
    const rings = feature.geometry.coordinates.map((coords) => {
        const n = coords.length - 1; // the last vertex repeats the first
        if (n < 8) return coords;
        const s = t * n;
        const i0 = Math.floor(s);
        const f = s - i0;
        const out = [];
        for (let i = 0; i < n; i++) {
            const a = coords[(i + i0) % n];
            const b = coords[(i + i0 + 1) % n];
            out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        }
        out.push(out[0]);
        return out;
    });
    return {...feature, geometry: {...feature.geometry, coordinates: rings}};
}

const PlacementGhost = forwardRef(function PlacementGhost({placing, moving, w, globe}, ref) {
    // { lng, lat, valid } | null — the live cursor probe pushed in from GameView.
    const [cur, setCur] = useState(null);
    const throttleRef = useRef({last: 0, timer: 0, pending: null});

    // Cancels any queued update, so a late timer can't move the ring back or show an old one.
    const cancelPending = () => {
        const t = throttleRef.current;
        if (t.timer) {
            clearTimeout(t.timer);
            t.timer = 0;
        }
        t.pending = null;
    };

    useImperativeHandle(
        ref,
        () => ({
            update: (lng, lat, valid) => {
                const t = throttleRef.current;
                const now = performance.now();
                if (now - t.last >= GHOST_MS) {
                    cancelPending();
                    t.last = now;
                    setCur({lng, lat, valid});
                    return;
                }
                // Inside the window: remember the newest probe and commit it once the
                // window closes, so the ring never sticks short of the cursor.
                t.pending = {lng, lat, valid};
                if (!t.timer) {
                    t.timer = setTimeout(
                        () => {
                            t.timer = 0;
                            t.last = performance.now();
                            if (t.pending) {
                                setCur(t.pending);
                                t.pending = null;
                            }
                        },
                        GHOST_MS - (now - t.last),
                    );
                }
            },
            clear: () => {
                cancelPending();
                setCur(null);
            },
        }),
        [],
    );
    useEffect(
        () => () => {
            if (throttleRef.current.timer) clearTimeout(throttleRef.current.timer);
        },
        [],
    );

    // Clears the ring and any queued update when placement ends, so the next one doesn't
    // flash the old ring.
    useEffect(() => {
        if (!placing && !moving) {
            cancelPending();
            setCur(null);
        }
    }, [placing, moving]);

    const active = !!(placing || moving);

    // Turns the ring during placement. It stays still for players who prefer reduced motion.
    const [turn, setTurn] = useState(0);
    useEffect(() => {
        if (!active) return undefined;
        if (prefersReducedMotion() || loadSettings().reduceMotion) return undefined;
        const t0 = performance.now();
        const id = setInterval(() => setTurn((((performance.now() - t0) / 1000) * GHOST_TURNS_PER_S) % 1), SPIN_MS);
        return () => clearInterval(id);
    }, [active]);

    const data = useMemo(() => {
        const f = [];
        if (active && cur) {
            const type = placing || w.units.find((u) => u.id === moving)?.type;
            const t = type ? UNITS[type] : null;
            const rad = t?.coastal
                ? COAST_KM
                : t?.detect
                  ? radarRangeOf(type)
                  : t?.orbital
                    ? t.range
                    : t?.kind === "offense"
                      ? t.range // strike reach — show where a silo/TEL/hypersonic can hit
                      : t && t.range <= 4000
                        ? t.range
                        : 160;
            const color = cur.valid ? GHOST_OK : GHOST_BAD;
            const min = t && t.kind === "defense" ? t.minRange || 0 : 0;
            const outer = spinRing(coverageRing(globe, cur.lng, cur.lat, rad, 56, min), cur.lat, rad, turn);
            outer.properties = {color, edge: 1};
            f.push(outer);
            // A fainter inner ring turning the other way. Skipped when a minimum range draws one.
            if (!min) {
                const innerKm = rad * GHOST_INNER_FRAC;
                const inner = spinRing(
                    coverageRing(globe, cur.lng, cur.lat, innerKm, 40),
                    cur.lat,
                    innerKm,
                    -turn * 0.6,
                );
                inner.properties = {color, edge: 0};
                f.push(inner);
            }
        }
        return {type: "FeatureCollection", features: f};
    }, [active, placing, moving, w, cur, globe, turn]);

    return (
        <>
            <Source id="ranges-ghost" type="geojson" data={data}>
                {/* Reach wash, inside the outer boundary only. */}
                <Layer
                    id="ghost-range-fill"
                    type="fill"
                    filter={["==", ["get", "edge"], 1]}
                    paint={{"fill-color": ["get", "color"], "fill-opacity": 0.06}}
                />
                <Layer
                    id="ghost-range-line"
                    type="line"
                    filter={["==", ["get", "edge"], 1]}
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": 1,
                        "line-opacity": 0.85,
                        "line-dasharray": [7, 7],
                    }}
                />
                <Layer
                    id="ghost-range-inner"
                    type="line"
                    filter={["==", ["get", "edge"], 0]}
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": 1,
                        "line-opacity": 0.22,
                        "line-dasharray": [4, 6],
                    }}
                />
            </Source>
            {/* A Marker, not a layer, so the crosshair stays the same size at every zoom. */}
            {active && cur && (
                <Marker longitude={cur.lng} latitude={cur.lat} anchor="center">
                    <div
                        className="db-ghost-mark"
                        style={{"--mark": cur.valid ? GHOST_OK : GHOST_BAD}}
                        aria-hidden="true"
                    >
                        <i className="tr" />
                        <i className="bl" />
                        <span className="db-ghost-cross" />
                    </div>
                </Marker>
            )}
        </>
    );
});

export default PlacementGhost;
