// A scripted loop, not the real game. It uses the game's own map and missile drawing (via
// `@game`), so it looks like a real match.
import {useEffect, useMemo, useRef, useState} from "react";
import {Layer, Marker, Source, useMap} from "react-map-gl/maplibre";
import WorldMap from "@game/components/maps/WorldMap.jsx";
import SkyLayer from "@game/components/maps/SkyLayer.jsx";
import CountryLabels from "@game/components/maps/CountryLabels.jsx";
import Explosion from "@game/components/maps/Explosion.jsx";
import UnitIcon from "@game/components/icons/UnitIcon.jsx";
import {UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {radarRangeOf, UNITS} from "@game/models/worlds/World.js";
import {geoCircle} from "@game/utils/geo/GeodesicUtility.js";
import {
    BACKDROP_CITY,
    CAM,
    CITY_HALO,
    DEFENDER,
    LABELS,
    LAT_AMP,
    LAT_PERIOD_S,
    LNG_AMP,
    LNG_PERIOD_S,
    PATROLS,
    SENSOR,
    SITES,
    ZOOM_AMP,
    ZOOM_PERIOD_S,
} from "../../constants/landing/HeroSceneConstants.js";
import {framePad} from "../../utils/landing/HeroCameraUtility.js";
import {paintMap} from "../../utils/landing/HeroMapPaintUtility.js";
import {EVENTS, threatsAt} from "../../utils/landing/HeroWaveUtility.js";

// One loop of the scene, in scene-seconds. Every scripted launch, intercept and
// impact finishes before this, then the clock wraps and the wave repeats.
const LOOP_SEC = 24;
const SIM_SPEED = 1; // scene-seconds per wall-second
const STATE_HZ = 30; // throttle React state churn / camera repaints

// A setTimeout that unmount can cancel. The callback also checks `live`, in case it was
// already queued.
function schedule(timers, live, fn, ms) {
    const t = setTimeout(() => {
        timers.delete(t);
        if (live.current) fn();
    }, ms);
    timers.add(t);
    return t;
}

// Ring sizes come from the game's unit stats so they match the real game. Silos and the
// airstrip get no ring.
const ringOf = (t) => {
    const u = UNITS[t];
    if (u?.kind === "defense") return {kind: "defense", km: u.range, inner: u.minRange || 0};
    const rk = radarRangeOf(t);
    if (rk > 0) return {kind: "radar", km: rk, inner: 0};
    return null;
};

// Passes the map up as soon as it exists, without waiting for `load`, which can hang when
// the hero starts at zero size.
function MapReady({onMap}) {
    const maps = useMap();
    useEffect(() => {
        const m = maps?.current?.getMap?.();
        if (m) onMap(m);
    }, [maps, onMap]);
    return null;
}

function Scene({onReady, still}) {
    const mapRef = useRef(null);
    const [mapObj, setMapObj] = useState(null); // render-value handle for SkyLayer
    const [proj, setProj] = useState({projectiles: [], interceptors: [], aircraft: []});
    const [booms, setBooms] = useState([]);
    const [cities, setCities] = useState(null); // all-nation city coords (backdrop + US)
    const [colors, setColors] = useState(null); // per-nation flag tints (GID_0 -> rgb)
    const colorsRef = useRef(null); // latest colors for the styledata handler

    // Loads city dots and country colors. A load that gets cancelled is retried.
    useEffect(() => {
        let alive = true;
        let controller = null;
        // An AbortController lets a cancel be told apart from a failed load. A retry asks only
        // for files still in `pending`.
        const pending = new Map([
            ["/data/cities.json", setCities],
            ["/assets/colors.json", setColors],
        ]);

        const load = () => {
            if (!alive || controller || !pending.size) return;
            const own = new AbortController();
            controller = own;
            let open = pending.size;
            const settle = () => {
                open -= 1;
                if (open === 0 && controller === own) controller = null;
            };
            for (const [url, apply] of [...pending]) {
                fetch(url, {signal: own.signal})
                    .then((r) => r.json())
                    .then((d) => {
                        pending.delete(url);
                        if (alive) apply(d);
                    })
                    .catch(() => {
                        // Cancelled, or the file is unreachable — the scene draws
                        // without it rather than holding the hero back.
                    })
                    .finally(settle);
            }
        };

        const stop = () => {
            if (!controller) return;
            controller.abort();
            controller = null;
        };

        // Safari drops requests when the page is hidden, so cancel first and retry on return.
        const onVisibility = () => {
            if (document.visibilityState === "hidden") stop();
            else load();
        };

        load();
        window.addEventListener("pagehide", stop);
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            alive = false;
            stop();
            window.removeEventListener("pagehide", stop);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, []);
    const startRef = useRef(null);
    const lastStRef = useRef(0);
    const seenRef = useRef(new Set());
    const trailsRef = useRef(PATROLS.map(() => []));
    const initedRef = useRef(false);
    // Detonations retire on their own timers and tile polling reschedules itself,
    // so both are held here for the unmount that has to stop them.
    const timersRef = useRef(new Set());
    const liveRef = useRef(true);

    useEffect(() => {
        liveRef.current = true;
        const timers = timersRef.current;
        return () => {
            liveRef.current = false;
            for (const t of timers) clearTimeout(t);
            timers.clear();
        };
    }, []);

    // Sets up the map as soon as it exists, since `load` may never fire if the hero starts
    // at zero size. Forces the first resize by hand.
    const initMap = (m) => {
        if (!m || initedRef.current) return;
        initedRef.current = true;
        mapRef.current = m;
        setMapObj(m);
        const reframe = () => {
            try {
                m.resize();
                m.jumpTo({center: [CAM.lng, CAM.lat], zoom: CAM.zoom, padding: framePad(m)});
            } catch {
                /* tearing down */
            }
        };
        reframe();
        // MapLibre only tracks WINDOW resizes; keep the canvas synced to its own box.
        try {
            const ro = new ResizeObserver(reframe);
            ro.observe(m.getContainer());
            m.once("remove", () => ro.disconnect());
        } catch {
            /* no ResizeObserver */
        }
        paintMap(m, colors);
        m.on("styledata", () => paintMap(m, colorsRef.current));
        // Tell the host to fade the scene in once real tiles have painted.
        if (onReady) {
            let done = false;
            const check = () => {
                if (done) return;
                try {
                    if (m.areTilesLoaded()) {
                        done = true;
                        onReady();
                        return;
                    }
                } catch {
                    /* tearing down */
                }
                schedule(timersRef.current, liveRef, check, 120);
            };
            schedule(timersRef.current, liveRef, check, 150);
        }
    };

    useEffect(() => {
        colorsRef.current = colors;
    }, [colors]);

    // Re-wash the political map once colors.json arrives after the map is up.
    useEffect(() => {
        const m = mapRef.current;
        if (m && colors) paintMap(m, colors);
    }, [mapObj, colors]);

    // Every nation's cities as faint backdrop dots — the same peppering the live
    // game map carries. Capitals read a touch larger.
    const backdropFC = useMemo(() => {
        if (!cities) return {type: "FeatureCollection", features: []};
        const features = [];
        for (const iso in cities) {
            if (iso === "US") continue; // US drawn brighter below
            for (const c of cities[iso]) {
                features.push({
                    type: "Feature",
                    properties: {cap: c.cap},
                    geometry: {type: "Point", coordinates: [c.lng, c.lat]},
                });
            }
        }
        return {type: "FeatureCollection", features};
    }, [cities]);

    // The homeland's cities, drawn like the player's own in-game: defender-colored
    // dots with a white ring, capitals larger — the cities the batteries defend.
    const usCitiesFC = useMemo(
        () => ({
            type: "FeatureCollection",
            features: (cities?.US || []).map((c) => ({
                type: "Feature",
                properties: {cap: c.cap},
                geometry: {type: "Point", coordinates: [c.lng, c.lat]},
            })),
        }),
        [cities],
    );

    // Range rings from the game's stats: solid for defense batteries, dashed for radars.
    const {defenseFC, radarFC} = useMemo(() => {
        const defense = [],
            radar = [];
        for (const s of SITES) {
            const r = ringOf(s.t);
            if (!r) continue;
            const f = geoCircle(s.at[0], s.at[1], r.km, 72, r.inner);
            (r.kind === "defense" ? defense : radar).push(f);
        }
        return {
            defenseFC: {type: "FeatureCollection", features: defense},
            radarFC: {type: "FeatureCollection", features: radar},
        };
    }, []);

    // One frame at loop time `st`: moves missiles and fighters, sets off explosions whose
    // time has passed, and moves the camera.
    const tick = (m, st) => {
        const {projectiles, interceptors} = threatsAt(st);

        // Interceptors on CAP: position, altitude, banked heading + rolling contrail.
        const aircraft = PATROLS.map((pt, i) => {
            const at = (f) => {
                const a = pt.phase + (f / pt.period) * Math.PI * 2;
                return [pt.base[0] + Math.cos(a) * pt.rx, pt.base[1] + Math.sin(a) * pt.ry];
            };
            const [lng, lat] = at(st);
            const [nlng, nlat] = at(st + 0.15); // a step ahead, for heading
            // Compass bearing of travel; the sprite's nose points north, so rotating
            // by this banks it into the turn (longitudes compressed by latitude).
            const heading = (Math.atan2((nlng - lng) * Math.cos((lat * Math.PI) / 180), nlat - lat) * 180) / Math.PI;
            const alt = 0.6;
            const trail = trailsRef.current[i];
            trail.push([lng, lat, alt]);
            if (trail.length > 18) trail.shift();
            return {id: `ac${i}`, lng, lat, alt, heading, trail: trail.slice()};
        });

        setProj({projectiles, interceptors, aircraft});

        // Sets off explosions whose time just passed, once per loop.
        const fresh = [];
        for (const e of EVENTS) {
            if (e.time <= st && !seenRef.current.has(e.id)) {
                seenRef.current.add(e.id);
                fresh.push({id: `${e.id}-${Math.round(st * 1000)}`, lng: e.lng, lat: e.lat, kind: e.kind});
            }
        }
        if (fresh.length) {
            setBooms((list) => [...list, ...fresh]);
            for (const e of fresh)
                schedule(timersRef.current, liveRef, () => setBooms((l) => l.filter((x) => x.id !== e.id)), 820);
        }

        // Camera drift + zoom breath.
        const T = performance.now() / 1000;
        const zoom = CAM.zoom + ZOOM_AMP * Math.sin(T * ((2 * Math.PI) / ZOOM_PERIOD_S));
        const lng = CAM.lng + LNG_AMP * Math.sin(T * ((2 * Math.PI) / LNG_PERIOD_S));
        const lat = CAM.lat + LAT_AMP * Math.sin(T * ((2 * Math.PI) / LAT_PERIOD_S));
        try {
            m.jumpTo({center: [lng, lat], zoom, padding: framePad(m)});
        } catch {
            /* tearing down */
        }
    };

    // Run the loop off requestAnimationFrame, throttling React state churn to
    // STATE_HZ. Reduced motion holds a single still frame instead.
    useEffect(() => {
        if (still) return;
        let raf,
            acc = 0,
            last = 0;
        const step = (ts) => {
            const m = mapRef.current;
            if (m) {
                if (startRef.current == null) startRef.current = last = ts;
                const dt = Math.min((ts - last) / 1000, 0.05);
                last = ts;

                // Perf: stand fully down while off-screen or the tab is hidden.
                const c = m.getContainer();
                const r = c.getBoundingClientRect();
                const vh = window.innerHeight || 0,
                    vw = window.innerWidth || 0;
                const onScreen =
                    document.visibilityState !== "hidden" && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
                if (!onScreen) {
                    raf = requestAnimationFrame(step);
                    return;
                }

                acc += dt;
                if (acc >= 1 / STATE_HZ) {
                    const elapsed = (ts - startRef.current) / 1000;
                    const st = (elapsed * SIM_SPEED) % LOOP_SEC;
                    if (st < lastStRef.current) seenRef.current.clear(); // looped
                    tick(m, st);
                    lastStRef.current = st;
                    acc = 0;
                }
            }
            raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [still]);

    return (
        <>
            <WorldMap globe={false} minZoom={2} onMap={initMap}>
                <MapReady onMap={initMap} />

                {/* Every nation's cities as faint dots — the live game's backdrop. */}
                <Source id="hero-backdrop" type="geojson" data={backdropFC}>
                    <Layer
                        id="backdrop-cities"
                        type="circle"
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 2.3, 1.3],
                            "circle-color": BACKDROP_CITY,
                            "circle-opacity": 0.5,
                        }}
                    />
                </Source>

                {/* Radar coverage — the game's dashed picket (drawn under defense
                    rings so the tighter engagement bubbles read on top). */}
                <Source id="hero-radar" type="geojson" data={radarFC}>
                    <Layer id="radar-fill" type="fill" paint={{"fill-color": SENSOR, "fill-opacity": 0.04}} />
                    <Layer
                        id="radar-ring"
                        type="line"
                        paint={{
                            "line-color": SENSOR,
                            "line-width": 0.9,
                            "line-opacity": 0.4,
                            "line-dasharray": [3, 3],
                        }}
                    />
                </Source>

                {/* Defense engagement rings — the game's solid battery footprints. */}
                <Source id="hero-defense" type="geojson" data={defenseFC}>
                    <Layer id="defense-fill" type="fill" paint={{"fill-color": SENSOR, "fill-opacity": 0.05}} />
                    <Layer
                        id="defense-ring"
                        type="line"
                        paint={{"line-color": SENSOR, "line-width": 0.9, "line-opacity": 0.45}}
                    />
                </Source>

                {/* The homeland's cities, lit like the player's own in-game. */}
                <Source id="hero-us-cities" type="geojson" data={usCitiesFC}>
                    <Layer
                        id="us-cities"
                        type="circle"
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 5, 3],
                            "circle-color": DEFENDER,
                            "circle-stroke-color": CITY_HALO,
                            "circle-stroke-width": ["case", ["==", ["get", "cap"], 1], 1.4, 0.7],
                            "circle-stroke-opacity": 0.85,
                        }}
                    />
                </Source>

                {SITES.map((s, i) => (
                    <Marker key={i} longitude={s.at[0]} latitude={s.at[1]} anchor="center" opacityWhenCovered="0">
                        <div className="grid place-items-center [filter:drop-shadow(0_0_5px_var(--sight-glow))_drop-shadow(0_1px_2px_var(--ink-black))]">
                            <UnitIcon
                                name={UNIT_ICON[s.t]}
                                color={DEFENDER}
                                size={s.t === "radar" || s.t === "carrier" ? 20 : 22}
                            />
                        </div>
                    </Marker>
                ))}

                {/* Interceptors on CAP — real aircraft sprite banked to heading and
                    lifted off the ground by its altitude, as a based jet reads in-game. */}
                {proj.aircraft.map((a) => (
                    <Marker
                        key={a.id}
                        longitude={a.lng}
                        latitude={a.lat}
                        anchor="center"
                        opacityWhenCovered="0"
                        offset={[0, -a.alt * 30]}
                    >
                        <div className="grid place-items-center [filter:drop-shadow(0_0_4px_var(--sight-glow-soft))_drop-shadow(0_1px_2px_var(--ink-black))]">
                            <span
                                className="inline-flex"
                                style={{transform: `rotate(${a.heading}deg) scale(${(0.7 + a.alt * 0.3).toFixed(3)})`}}
                            >
                                <UnitIcon name={UNIT_ICON.interceptor} color={SENSOR} size={16} />
                            </span>
                        </div>
                    </Marker>
                ))}

                {booms.map((e) => (
                    <Marker key={e.id} longitude={e.lng} latitude={e.lat} anchor="center" opacityWhenCovered="0">
                        <Explosion kind={e.kind} />
                    </Marker>
                ))}
            </WorldMap>
            <SkyLayer
                map={mapObj}
                projectiles={proj.projectiles}
                interceptors={proj.interceptors}
                aircraft={proj.aircraft}
            />
            <CountryLabels map={mapObj} labels={LABELS} />
        </>
    );
}

export default function HeroDefenseScene({still = false, onReady}) {
    return (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
            <Scene still={still} onReady={onReady} />
            <div className="absolute inset-0 bg-scrim-thin" />
        </div>
    );
}
