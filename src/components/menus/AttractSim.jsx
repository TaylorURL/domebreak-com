// A real AI-only game on the slowly spinning globe behind the menu and login screens. Wars keep starting;
// when one ends, a new set of nations takes over. Effects re-run on w.time, which exhaustive-deps can't see.
/* eslint-disable react-hooks/exhaustive-deps */
import {useEffect, useMemo, useRef, useState} from "react";
import {Layer, Marker, Source} from "react-map-gl/maplibre";
import WorldMap from "../maps/WorldMap.jsx";
import ThreatTimeline from "../strikes/ThreatTimeline.jsx";
import SkyLayer from "../maps/SkyLayer.jsx";
import Explosion from "../maps/Explosion.jsx";
import KillMark from "../maps/KillMark.jsx";
import FalloutCloud from "../maps/FalloutCloud.jsx";
import UnitMark from "../icons/UnitMark.jsx";
import {
    atWar,
    createWorld,
    declareWar,
    falloutIntensity,
    step,
    unitLabel,
    UNITS,
    vitalityOf,
} from "../../models/worlds/World.js";
import {buildSetup} from "../../models/games/NewGame.js";
import {circle, geoCircle, GEODESIC_MAX_KM} from "../../utils/geo/GeodesicUtility.js";
import {norm01} from "../../utils/math/MathUtility.js";
import {blastSpec, KILL_MARK_MS} from "../../constants/maps/BlastConstants.js";
import {blastInView, createImpactTracker} from "../../services/maps/ImpactService.js";
import {MAX_SLOTS} from "../../constants/games/GameConstants.js";
import {useStrikes} from "../../hooks/games/useStrikes.js";
import {useEngine} from "../../hooks/games/useEngine.js";
import {useLatestRef} from "../../hooks/lifecycle/useLatestRef.js";
import {vitPaint} from "../../utils/vitality/VitalityUtility.js";
import {STIPPLE_PATTERN} from "../../services/maps/MapPatternService.js";
import {buildPoliticalTint, SOLID, standingInk} from "../../utils/maps/PoliticalTintUtility.js";

const CAST_SIZE = MAX_SLOTS; // fill every belligerent slot the engine supports (16)
const SIM_SPEED = 4; // wall-clock drama without the 10× blur
// Beside a menu the build-up before the featured nation's first strike is played ahead a little in every frame, so
// there is a war to watch within seconds. It gives up after this much game time.
const OPENING_MAX_SEC = 420;
const OPENING_STEP_SEC = 0.1;
const OPENING_BUDGET_MS = 6;
const LULL_SPEED = 12; // later quiet spells pass at this speed
const OPENING_FRONTS = 6; // wars lit immediately so the whole globe is alight
const LEAD_FRONTS = 4; // how many of those the featured nation is in, so its colors and timeline have a war to show
const ESCALATE_MS = 7000; // a new front roughly every 7s of wall time
// What the menu's column and timeline cover, so the globe is centered in the rest. They match --menu and --time.
const MENU_PAD = {top: 0, right: 0, bottom: 118, left: 400};
const NO_PAD = {top: 0, right: 0, bottom: 0, left: 0};

// Camera: the globe spins steadily while the view slowly zooms in and out and drifts north and south.
const SPIN_DEG_PER_S = 360 / 90; // one revolution every ~90s — clearly turning, still calm
const ZOOM_MIN = 1.9; // pulled all the way out: the whole planet as a war-room globe
const ZOOM_MAX = 3.2; // pushed in: continents, borders and missile arcs read clearly
const ZOOM_MID = (ZOOM_MIN + ZOOM_MAX) / 2;
const ZOOM_AMP = (ZOOM_MAX - ZOOM_MIN) / 2;
const ZOOM_PERIOD_S = 42; // one full out→in→out breath
const LAT_BASE = 20; // centre latitude the wander oscillates around
const LAT_AMP = 16; // north/south sweep
const LAT_PERIOD_S = 74;
// Unit sprites fade in as the camera pushes past the whole-earth view and fade
// out as it pulls back, so the wide end of the breath stays clean.
const UNIT_FADE = [2.05, 2.75];
// Beside a menu the globe swings to and fro over the featured nation, so its war stays in view.
const SWING_DEG = 26;
const SWING_PERIOD_S = 80;
const SWING_ZOOM_MIN = 2.2;

const ORBIT_LIFT_PX = 34; // screen lift per unit of orbitLift, matching the live map

// Stable empty FeatureCollection for "no fallout this tick" — same identity every
// idle tick so the <Source> deep-equal never runs.
const SIDE_OF_COLOR = {[SOLID.mine]: "own", [SOLID.ally]: "ally", [SOLID.war]: "hostile"};
const EMPTY_FC = {type: "FeatureCollection", features: []};
// Fallout footprint ring, matching the live map: a geodesic cap on the globe,
// falling back to the Mercator disc past a hemisphere. Attract is always globe.
const falloutRing = (lng, lat, km, steps) => (km <= GEODESIC_MAX_KM ? geoCircle : circle)(lng, lat, km, steps);

// Nations to pick from, by region. Only 16 can fight (MAX_SLOTS), so picks are spread over every
// continent to put wars all over the globe.
const DEMO_REGIONS = {
    americas: ["US", "CA", "BR", "AR", "MX", "CO"],
    europe: ["GB", "FR", "DE", "IT", "ES", "PL", "UA"],
    mideast: ["RU", "TR", "IR", "SA", "EG", "PK"],
    asia: ["CN", "IN", "JP", "KR", "ID", "TH", "VN"],
    africa: ["ZA", "NG", "DZ"],
    oceania: ["AU"],
};

// Round-robin draft: shuffle each region, then pull one per region in rotation
// until the cast is full. Guarantees geographic spread every remount.
function draftCast(data) {
    const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
    const buckets = Object.values(DEMO_REGIONS).map((r) => shuffle(r.filter((iso) => data.cities[iso]?.length)));
    const cast = [];
    for (let i = 0; cast.length < CAST_SIZE && buckets.some((b) => b.length); i++) {
        const b = buckets[i % buckets.length];
        if (b.length) cast.push(b.shift());
    }
    return cast;
}

function demoWorld(data) {
    // Throwaway spectacle — Math.random is fine here, determinism only matters in real games.
    const cast = draftCast(data);
    const setup = buildSetup(data, cast[0], cast.slice(1), Math.floor(Math.random() * 1e9) || 1);
    setup.nations.forEach((n) => {
        n.isAi = true;
    });
    const w = createWorld(setup);
    w.speed = SIM_SPEED;
    w.paused = false;
    // Attract mode is pure spectacle — the war director ignites fronts at t=0,
    // so bypass the opening-grace ceasefire that would otherwise reject them.
    if (w.rules) w.rules.playerGraceSec = 0;
    return w;
}

// With `lead`, only wars the featured nation is in.
function igniteFront(w, lead = false) {
    const live = w.nations.filter((n) => n.alive);
    const pairs = [];
    for (const a of live)
        for (const b of live) {
            if (lead && a.slot !== w.mySlot && b.slot !== w.mySlot) continue;
            if (a.slot < b.slot && !atWar(w, a.slot, b.slot)) pairs.push([a.slot, b.slot]);
        }
    if (!pairs.length) return;
    const [a, b] = pairs[(Math.random() * pairs.length) | 0];
    declareWar(w, a, b);
}

function AttractWorld({data, onOver, framed, onReady}) {
    const world = useMemo(() => demoWorld(data), [data]);
    const [w] = useEngine(world);
    const mapRef = useRef(null);
    const [mapReady, setMapReady] = useState(0);
    const [explosions, setExplosions] = useState([]);
    const seen = useRef(new Set());
    const impacts = useRef(null);
    impacts.current ??= createImpactTracker();
    const ended = useRef(false);
    const lead = w.nations.find((n) => n.slot === w.mySlot);
    const strikes = useStrikes({w, mySlot: w.mySlot, projectiles: w.projectiles});

    const underway = strikes.inbound.length > 0 || strikes.outbound.length > 0;
    useEffect(() => {
        w.speed = framed && !underway ? LULL_SPEED : SIM_SPEED;
        if (!framed || underway) return;
        let raf;
        const ahead = () => {
            const end = performance.now() + OPENING_BUDGET_MS;
            const quiet = () => !w.projectiles.some((p) => p.slot === w.mySlot) && w.time < OPENING_MAX_SEC;
            while (!w.paused && !w.over && quiet() && performance.now() < end) step(w, OPENING_STEP_SEC);
            if (w.time < OPENING_MAX_SEC) raf = requestAnimationFrame(ahead);
        };
        raf = requestAnimationFrame(ahead);
        return () => cancelAnimationFrame(raf);
    }, [w, framed, underway]);

    // One color per nation, as in a real match, used for its land, cities and units: the player's nation
    // blue, enemies red, allies pale blue, others slate.
    const relSig = w.nations.reduce((acc, n) => {
        const me = w.nations.find((x) => x.slot === w.mySlot);
        return `${acc}${me?.relations?.[n.slot] ?? ""}${n.active === false ? 0 : 1}${n.wipedOut ? 1 : 0}`;
    }, "");
    const slotColors = useMemo(() => {
        const me = w.nations.find((n) => n.slot === w.mySlot);
        const out = [];
        for (const n of w.nations) out[n.slot] = standingInk(n, w.mySlot, me);
        return out;
    }, [relSig, w.nations]);
    const sideOf = (slot) => SIDE_OF_COLOR[slotColors[slot]] || "peace";
    const slotColor = (slot) => slotColors[slot] || SOLID.neutral;

    // War director: open with several fronts, then keep escalating.
    useEffect(() => {
        for (let i = 0; i < OPENING_FRONTS; i++) igniteFront(w, i < LEAD_FRONTS);
        const t = setInterval(() => igniteFront(w), ESCALATE_MS);
        return () => clearInterval(t);
    }, [w]);

    // Omniscient explosion feed — same event contract GameView consumes, no
    // per-slot visibility filter and no sound.
    useEffect(() => {
        const fresh = [];
        for (const e of w.events) {
            if (seen.current.has(e.id)) continue;
            seen.current.add(e.id);
            if (e.type === "intercept") {
                fresh.push({
                    id: e.id,
                    lng: e.lng,
                    lat: e.lat,
                    kind: "intercept",
                    alt: e.alt || 0,
                    ...impacts.current.cause(w, e, mapRef.current),
                });
            } else if (e.type === "hit" || e.type === "destroy" || e.type === "mirv" || e.type === "miss") {
                // Blasts in the air (a MIRV split, a missed interception) are drawn at their height;
                // the rest sit on the ground.
                const alt = e.type === "mirv" || e.type === "miss" ? e.alt || 0 : 0;
                fresh.push({
                    id: e.id,
                    lng: e.lng,
                    lat: e.lat,
                    kind: e.type,
                    side: e.slot === w.mySlot ? "own" : "hostile",
                    alt,
                    ...(e.type === "hit" || e.type === "destroy" ? impacts.current.cause(w, e, mapRef.current) : {}),
                });
                // Confirmed unit kill: the "target eliminated" reticle over the fireball.
                if (e.type === "destroy" && e.kind === "unit")
                    fresh.push({id: `${e.id}-kill`, lng: e.lng, lat: e.lat, kind: "kill", alt: 0});
            }
        }
        if (seen.current.size > 500) seen.current = new Set(w.events.map((e) => e.id));
        if ((w.over || lead?.alive === false) && !ended.current) {
            ended.current = true;
            onOver?.();
        }
        impacts.current.remember(w);
        const shown = fresh.filter((e) => blastInView(mapRef.current, e));
        if (!shown.length) return;
        setExplosions((list) => [...list, ...shown]);
        for (const e of shown) {
            const life = e.kind === "kill" ? KILL_MARK_MS : blastSpec(e.kind, e.warhead).life;
            setTimeout(() => setExplosions((list) => list.filter((x) => x.id !== e.id)), life + 50);
        }
    }, [w.time]);

    // Country colors, worked out the same way as in a real match. Re-applied when a relation changes or
    // the map style reloads.
    useEffect(() => {
        const m = mapRef.current;
        if (!m) return;
        const {tint, line} = buildPoliticalTint({nations: w.nations, mySlot: w.mySlot});
        try {
            m.setPaintProperty("country-tint", "fill-color", tint);
            m.setPaintProperty("country-line", "line-color", line);
        } catch {
            /* style not ready yet — retry keyed on mapReady below */
        }
    }, [relSig, mapReady]);

    // Recenter the globe beside the menu rail: left projection padding shifts the
    // sphere clear of the console. The camera loop below never touches padding.
    useEffect(() => {
        const m = mapRef.current;
        if (!m) return;
        try {
            m.easeTo({padding: framed ? MENU_PAD : NO_PAD, duration: 600});
        } catch {
            /* map tearing down */
        }
    }, [framed]);

    // The camera loop, based on time so it moves at the same speed at any frame rate. It also fades units
    // by zoom, and leaves the menu padding alone.
    // Unframed, it opens over the featured nation, which the spin then carries slowly out of view.
    const home = useMemo(() => {
        const own = w.cities.filter((c) => c.slot === w.mySlot);
        const c = own.find((x) => x.cap) || own[0];
        return {lng: c?.lng ?? 24, lat: c?.lat ?? LAT_BASE};
    }, [w]);
    const framedRef = useLatestRef(framed);
    const cam = useRef({
        lng: home.lng - 12,
        started: null,
        last: 0,
        paintAcc: 0,
    });
    useEffect(() => {
        let raf;
        const RENDER_HZ = 30; // MapLibre repaint cap — cheaper than repainting every rAF frame
        const frame = (t) => {
            const m = mapRef.current;
            if (m) {
                const st = cam.current;
                if (st.started == null) st.started = st.last = t;
                const dt = Math.min((t - st.last) / 1000, 0.05); // clamp long frames (tab defocus)
                st.last = t;

                // Pause the game and stop drawing while the globe is off screen or the tab is hidden,
                // so the rest of the page stays smooth.
                const c = m.getContainer();
                const r = c.getBoundingClientRect();
                const vh = window.innerHeight || 0,
                    vw = window.innerWidth || 0;
                const onScreen =
                    document.visibilityState !== "hidden" && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
                if (!onScreen) {
                    w.paused = true;
                    raf = requestAnimationFrame(frame);
                    return;
                }
                if (w.paused) w.paused = false;

                const elapsed = (t - st.started) / 1000;
                st.lng += SPIN_DEG_PER_S * dt;
                st.paintAcc += dt;
                if (st.paintAcc >= 1 / RENDER_HZ) {
                    st.paintAcc = 0;
                    let zoom = ZOOM_MID + ZOOM_AMP * Math.sin(elapsed * ((2 * Math.PI) / ZOOM_PERIOD_S) - Math.PI / 2);
                    let lat = LAT_BASE + LAT_AMP * Math.sin(elapsed * ((2 * Math.PI) / LAT_PERIOD_S));
                    if (framedRef.current) {
                        st.lng = home.lng - SWING_DEG * Math.cos(elapsed * ((2 * Math.PI) / SWING_PERIOD_S));
                        lat = home.lat * 0.75 + (lat - LAT_BASE) * 0.4;
                        zoom = Math.max(zoom, SWING_ZOOM_MIN);
                    }
                    try {
                        m.jumpTo({center: [st.lng, lat], zoom});
                        const [lo, hi] = UNIT_FADE;
                        const o = norm01(zoom, lo, hi);
                        c.style.setProperty("--db-unit-opacity", o.toFixed(3));
                        c.classList.toggle("db-units-faded", o < 0.04);
                    } catch {
                        /* map tearing down */
                    }
                }
            }
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
    }, []);

    // Cities as standing-colored dots that scar into craters as they die — the
    // same three-layer treatment (ruin / damage halo / live dot) GameView uses.
    const cityFC = useMemo(
        () => ({
            type: "FeatureCollection",
            features: w.cities.map((c) => ({
                type: "Feature",
                properties: {
                    cap: c.cap ? 1 : 0,
                    dead: c.alive ? 0 : 1,
                    vit: c.alive ? vitalityOf(c) : 1,
                    color: c.alive ? slotColor(c.slot) : "#4b5c70",
                },
                geometry: {type: "Point", coordinates: [c.lng, c.lat]},
            })),
        }),
        [w.cities, w.time, slotColors],
    );

    // The grey fallout haze over nuclear strikes: one shape per cloud, as strong as the cloud is.
    const falloutFC = useMemo(() => {
        const clouds = (w.effects || []).filter((fx) => fx.type === "fallout");
        if (!clouds.length) return EMPTY_FC;
        return {
            type: "FeatureCollection",
            features: clouds.map((fx) => {
                const c = falloutRing(fx.lng, fx.lat, fx.radiusKm, 48);
                c.properties = {intensity: falloutIntensity(fx.age)};
                return c;
            }),
        };
    }, [w.effects, w.time]);

    return (
        <>
            <WorldMap
                globe
                onMap={(m) => {
                    mapRef.current = m;
                    try {
                        // Correct the canvas if the map initialized before its container
                        // had size (leaves the GL canvas stuck at its 400×300 fallback).
                        m.resize();
                        m.jumpTo({
                            center: [cam.current.lng, LAT_BASE],
                            zoom: ZOOM_MIN,
                            padding: framed ? MENU_PAD : NO_PAD,
                        });
                    } catch {
                        /* map tearing down */
                    }
                    setMapReady((x) => x + 1);
                    // Tell the host (such as the website) once the first tiles are drawn, so it can fade the
                    // globe in at the right moment.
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
                            setTimeout(check, 120);
                        };
                        setTimeout(check, 150);
                    }
                }}
            >
                {/* Radioactive fallout haze, drawn under the cities so ruins and dots
                    stay legible on top — same treatment as the live map. */}
                <Source id="attract-fallout" type="geojson" data={falloutFC}>
                    <Layer
                        id="attract-fallout-haze"
                        type="fill"
                        paint={{
                            "fill-pattern": STIPPLE_PATTERN,
                            "fill-opacity": ["*", ["get", "intensity"], 0.5],
                        }}
                    />
                    <Layer
                        id="attract-fallout-edge"
                        type="line"
                        paint={{
                            "line-color": "#dce6f1",
                            "line-width": 1,
                            "line-dasharray": [2, 2],
                            "line-opacity": ["*", ["get", "intensity"], 0.5],
                        }}
                    />
                </Source>

                <Source id="attract-src" type="geojson" data={cityFC}>
                    {/* Destroyed city: a black crater inside a red scar ring. */}
                    <Layer
                        id="attract-city-ruin"
                        type="circle"
                        filter={["==", ["get", "dead"], 1]}
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 9, 7],
                            "circle-color": "#05080c",
                            "circle-opacity": 0.88,
                            "circle-stroke-color": "#e0574f",
                            "circle-stroke-width": 1.6,
                            "circle-stroke-opacity": 0.85,
                        }}
                    />
                    {/* Damage halo: green→white→red ring that thickens as a city is hit. */}
                    <Layer
                        id="attract-city-health"
                        type="circle"
                        filter={["<", ["get", "vit"], 0.999]}
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 8, 6],
                            "circle-color": "rgba(0,0,0,0)",
                            "circle-stroke-width": ["interpolate", ["linear"], ["get", "vit"], 0, 3, 1, 0.6],
                            "circle-stroke-color": vitPaint(),
                            "circle-stroke-opacity": [
                                "interpolate",
                                ["linear"],
                                ["get", "vit"],
                                0,
                                0.95,
                                0.9,
                                0.85,
                                1,
                                0,
                            ],
                        }}
                    />
                    <Layer
                        id="attract-cities"
                        type="circle"
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 2.8, 1.5],
                            "circle-color": ["case", ["==", ["get", "dead"], 1], "#05080c", "#f2f7ff"],
                            "circle-stroke-color": ["get", "color"],
                            "circle-stroke-width": ["case", ["==", ["get", "cap"], 1], 1.8, 1],
                        }}
                    />
                </Source>

                {w.units
                    .filter((u) => u.hp > 0)
                    .map((u) => {
                        const def = UNITS[u.type];
                        if (!def) return null;
                        const air = !!(def.airSpeed && u.baseId);
                        if (air && (!u.phase || u.phase === "ground")) return null; // housed in the base — not on the map
                        const orbital = !!def.orbital;
                        const alt = air ? u.alt || 0 : 0;
                        // Orbital assets float above the surface (like the live map) so a
                        // satellite reads as being in orbit rather than sitting on land.
                        const offset = orbital
                            ? [0, -Math.round((def.orbitLift || 1) * ORBIT_LIFT_PX)]
                            : air
                              ? [0, -alt * 30]
                              : undefined;
                        return (
                            <Marker
                                key={u.id}
                                longitude={u.lng}
                                latitude={u.lat}
                                anchor="center"
                                opacityWhenCovered="0"
                                offset={offset}
                            >
                                <div
                                    className={`opacity-(--db-unit-opacity,1)${orbital ? " db-orbital" : ""}`}
                                    style={
                                        air
                                            ? {opacity: u.vis ?? 1, transform: `scale(${(0.7 + alt * 0.3).toFixed(3)})`}
                                            : undefined
                                    }
                                >
                                    <UnitMark type={u.type} side={sideOf(u.slot)} size={air ? 15 : 18} />
                                </div>
                            </Marker>
                        );
                    })}

                {/* Animated fallout epicenters: the living trefoil core that sits on
                    top of the haze, matching the live map's centerpiece. */}
                {(w.effects || [])
                    .filter((fx) => fx.type === "fallout")
                    .map((fx) => (
                        <Marker key={fx.id} longitude={fx.lng} latitude={fx.lat} anchor="center" opacityWhenCovered="0">
                            <FalloutCloud intensity={falloutIntensity(fx.age)} />
                        </Marker>
                    ))}

                {explosions.map((e) => (
                    <Marker
                        key={e.id}
                        longitude={e.lng}
                        latitude={e.lat}
                        anchor="center"
                        opacityWhenCovered="0"
                        offset={[0, -(e.alt || 0) * 70]}
                    >
                        {e.kind === "kill" ? (
                            <KillMark />
                        ) : (
                            <Explosion kind={e.kind} side={e.side} warhead={e.warhead} angle={e.angle} />
                        )}
                    </Marker>
                ))}
            </WorldMap>
            <SkyLayer
                map={mapRef.current}
                mySlot={w.mySlot}
                projectiles={w.projectiles}
                interceptors={w.interceptors}
                aircraft={w.units.filter((u) => u.baseId && u.hp > 0 && (u.alt || 0) > 0.02)}
                tick={w.time}
            />
            {framed && (
                <div className="absolute bottom-0 right-0 left-[var(--menu)]">
                    <ThreatTimeline
                        title={`Time to Impact, ${lead?.name}`}
                        inbound={strikes.inbound}
                        outbound={strikes.outbound}
                        nameOf={(g) => g.target?.name || (g.target ? unitLabel(g.target.type) : "Open Ground")}
                        onFocus={() => {}}
                    />
                </div>
            )}
        </>
    );
}

export default function AttractSim({data, framed, onReady}) {
    // Remount with a fresh cast once a war fully resolves.
    const [gen, setGen] = useState(0);
    if (!data) return null;
    return (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
            <AttractWorld
                key={gen}
                data={data}
                framed={framed}
                onReady={gen === 0 ? onReady : undefined}
                onOver={() => setTimeout(() => setGen((g) => g + 1), 4000)}
            />
        </div>
    );
}
